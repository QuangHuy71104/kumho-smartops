# Cơ sở dữ liệu KSOps

Các migration SQL trong `migrations/` là nguồn chính cho schema PostgreSQL. `schema.ts` cung cấp ánh xạ Drizzle cho các bảng được sử dụng bởi mã TypeScript và công cụ database.

## Áp dụng migration

Dùng `MIGRATION_DATABASE_URL` trong môi trường shell cho `npm run db:migrate:status` và `npm run db:migrate`. Runner sắp xếp migration theo tên, kiểm tra checksum và chạy dưới advisory lock. Tạo migration mới khi thay đổi schema đã triển khai.

| Migration | Phạm vi |
|---|---|
| `0001`–`0005` | Tổ chức, IAM, đội xe, nhân sự, hàng hóa, điều phối, audit, outbox, RLS và schema tương thích |
| `0006`–`0008` | Bảng vận hành, Work Center và cập nhật thời gian vận hành |
| `0009`–`0013` | Supabase Auth, portal quản lý, tuần lịch, sơ đồ ghế và hồ sơ khách |
| `0014`–`0020` | Thanh toán, hoàn tiền, QR lên xe, VNPay Sandbox, trung chuyển, gửi đồ và ràng buộc giữ ghế |
| `0021`–`0024` | CRM, khảo sát, tọa độ địa chỉ, danh bạ số điện thoại, liên hệ nghiệp vụ, ca làm và chấm công |
| `0025`–`0026` | Gắn xe và ca tài xế với chuyến bổ sung, đặt vé tự động qua sổ đặt vé và kho ghế dùng chung |

`npm run db:setup:supabase` đọc `MIGRATION_DATABASE_URL` từ shell hoặc `.env.local`, áp dụng migration, rồi chạy relational seed và Work Center seed trên cùng database. Dùng lệnh này cho database phát triển hoặc trình diễn. Sau khi thiết lập, ứng dụng dùng `DATABASE_URL` để kết nối runtime.

## Dữ liệu trình diễn

- `npm run db:seed:relational` dùng `DATABASE_URL` để nạp dữ liệu vận hành giả lập hoặc chuyển bản ghi tương thích cũ sang các bảng quan hệ. Seed có thể chạy lại và giữ các bản ghi người dùng đã thêm.
- `npm run db:seed:work-center` tạo hàng đợi ban đầu phục vụ luồng minh họa của Work Center. Tám nhóm tác nghiệp trong hàng đợi là mô hình nghiệp vụ nội bộ. Quyền đăng nhập hiện tại của KumhoGo và KSOps là `customer` và `manager`.
- Seed cargo pilot tại `seeds/dev/001_synthetic_pilot.sql` dùng database test riêng. Script yêu cầu hai cờ phát triển trước khi ghi dữ liệu.

```powershell
$env:PGOPTIONS = "-c ksops.environment=development -c ksops.allow_synthetic_seed=yes"
psql $env:MIGRATION_DATABASE_URL -v ON_ERROR_STOP=1 -f db/seeds/dev/001_synthetic_pilot.sql
```

## Lịch chuyến và đặt vé tự động

Ứng dụng tạo khung lịch đặt vé cuốn chiếu theo giờ Việt Nam khi đọc danh mục chuyến. Tác vụ `refresh_live_transport_operations()` cập nhật trạng thái vận hành. Trên Supabase có `pg_cron`, migration `0026` lập lịch `refresh_automatic_web_bookings()` mỗi phút để xử lý các lượt đã đến giờ và giải phóng chỗ hết hạn. Tác vụ `ksops-automatic-booking-catalog` làm mới danh mục lúc 06:05 giờ Việt Nam khi có `pg_net` và URL đã được cấu hình bằng `configure_automatic_booking_catalog(...)`.

Đơn tự động có `automatic_slot` và thời hạn giữ chỗ. Đơn dùng cùng bảng vé và kho ghế với luồng đặt vé, ở trạng thái chờ trả tiền mặt cho đến khi hết hạn hoặc được xử lý tại quầy. Tác vụ cũ dùng ledger `demo_web_bookings` đã được thay thế bởi migration `0026`.

## Xác thực và quyền dữ liệu

- Cấu hình Supabase Auth và cấp quản lý theo [README](../README.md). Các route server đọc hồ sơ, vé, thông tin liên hệ và đơn hỗ trợ từ các bảng nghiệp vụ `public` đã giới hạn quyền truy cập.
- Phân hệ cargo pilot bootstrap RLS trong transaction với `app.organization_id` và `app.principal_id`. Giới hạn nghiệp vụ theo chi nhánh, tuyến hoặc đội xe được kiểm tra ở application service. Payload PII của cargo pilot có thiết kế schema private dành cho ciphertext và HMAC.
- Quản lý quyền runtime pilot theo [hướng dẫn database admin](admin/README.md). Giữ riêng database, tài khoản migration và thông tin kết nối giữa môi trường phát triển, Sandbox và pilot.
