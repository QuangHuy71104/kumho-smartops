# KumhoGo và KSOps Transport Control

KumhoGo là website đặt vé hành khách. KSOps là cổng quản lý vận hành trên cùng hệ thống. [Mở KumhoGo trên Vercel](https://kumho-smartops.vercel.app) · [Đăng nhập KSOps](https://kumho-smartops.vercel.app/quan-tri/dang-nhap)

KSOps bao quát đội xe, tài xế, đơn vận chuyển hàng hóa, điều phối, vé hành khách, hợp đồng, bảo dưỡng, tài chính và báo cáo.

## Chức năng hiện tại

| Người dùng | Các trang và thao tác chính |
|---|---|
| Khách | Tìm tuyến, xem lịch chạy, chọn loại xe và ghế, chỉnh giỏ vé, chọn trung chuyển, tra cứu bằng mã vé và số điện thoại, xem tin tức, hóa đơn, liên hệ và trò chuyện với Bíp. |
| Khách đăng nhập Google | Hoàn thiện hồ sơ trước khi đặt vé, theo dõi **Vé của tôi** và **Lịch sử mua vé**, hủy hoặc đặt lại, tải hoặc chia sẻ QR theo ghế. Có thể chọn tiền mặt hoặc VNPay Sandbox khi môi trường đã được cấu hình. |
| Bán vé và CSKH | Bán, sửa, hủy vé, thu tiền, xử lý thông tin khách hàng, hỗ trợ, đơn hàng và hợp đồng. |
| Điều hành | Quản lý lịch chạy, quét vé, trung chuyển, điều phối, đội xe, tài xế, ca làm và bảo dưỡng. |
| Kế toán | Xem vé, đối soát thanh toán, ghi nhận hoàn tiền, quản lý hóa đơn, công nợ và báo cáo. |
| Quản lý tổng | Xem và xử lý toàn bộ phân hệ KSOps, quản lý công việc, tin tức và phân quyền nhân viên. |

- Trang khách có tiếng Việt, tiếng Anh, giao diện sáng và tối. Bíp dùng Gemini với kiến thức dịch vụ của KumhoGo.
- Danh bạ dùng số điện thoại để tìm hồ sơ. Quản lý tổng và nhân viên bán vé được sửa hồ sơ do quầy tạo và cập nhật số điện thoại với lịch sử số cũ. Khách Google cập nhật các thông tin hồ sơ còn lại từ tài khoản của mình.
- Khách có thể chọn địa chỉ trên bản đồ khi hoàn thiện hồ sơ hoặc yêu cầu trung chuyển. Phí trung chuyển là 30.000 đồng.
- Lịch chạy theo giờ Việt Nam, có các loại xe ghế ngồi, giường nằm và giường phòng tùy tuyến. Chuyến đóng đặt chỗ 30 phút trước giờ khởi hành.
- Manager nhập từng chuyến hoặc nhập CSV tại **Bán vé → Quản lý lịch chạy**. Website mở bán các chuyến đã công bố. Hệ thống đã dừng tạo đơn tự động, còn lịch sử được giữ lại và các chỗ tự động chưa thanh toán vẫn được giải phóng khi hết hạn.
- Khách có thể đổi sang chuyến khác trên cùng tuyến và xem chênh lệch giá trước khi xác nhận. Khách theo dõi yêu cầu hỗ trợ bằng mã riêng hoặc tài khoản đã gửi.

## Chạy cục bộ

Yêu cầu Node.js 22 và npm. Sao chép cấu hình của môi trường phát triển vào `.env.local`, rồi chạy:

```powershell
npm ci
npm run dev
```

Mở `http://localhost:3000`. Kiểm tra bằng `npm run check` và `npm run build`. Với bài kiểm thử PostgreSQL của phân hệ hàng hóa, dùng database test riêng theo [kế hoạch kiểm thử](docs/TEST_PLAN.md).

## PostgreSQL và đăng nhập

1. Tạo project Supabase dành cho môi trường phát triển. Bật Google trong Supabase Auth và cấu hình callback theo môi trường.
2. Điền các biến bên dưới vào `.env.local`. Dùng tài khoản migration riêng để chuẩn bị cơ sở dữ liệu.
3. Chạy `npm run db:setup:supabase` để áp dụng migration và seed dữ liệu trình diễn trên database được chỉ định bởi `MIGRATION_DATABASE_URL`. Khi cập nhật schema riêng, chạy `npm run db:migrate` với biến đó trong môi trường shell.
4. Tạo người dùng email/mật khẩu trong Supabase Auth rồi chạy `SELECT public.promote_user_to_manager('manager@example.com');` bằng tài khoản migration để cấp quyền quản lý tổng ban đầu. Với các tài khoản email tiếp theo, vào **Tổng quan → Phân quyền nhân viên** để cấp, đổi hoặc thu hồi quyền KSOps. Khách Google được cấp vai trò `customer` khi hồ sơ được tạo.

Trong Google Cloud, dùng URL callback Supabase dạng `https://<project-ref>.supabase.co/auth/v1/callback`. Trong Supabase **Authentication → URL Configuration**, đặt **Site URL** theo tên miền triển khai và thêm `/auth/customer/callback` cho từng origin dùng đăng nhập, chẳng hạn `http://localhost:3000/auth/customer/callback` khi chạy cục bộ.

## Biến môi trường

| Phạm vi | Biến |
|---|---|
| Kết nối runtime | `DATABASE_URL`, `SUPABASE_DB_CA` nếu cần CA riêng |
| Đăng nhập Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Migration và kiểm thử | `MIGRATION_DATABASE_URL`, `TEST_DATABASE_URL`, `PGOPTIONS` cho seed pilot |
| Bíp | `GEMINI_API_KEY` |
| VNPay Sandbox | `NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO`, `KUMHOGO_DEMO_PROJECT_REF`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `KUMHOGO_VNPAY_SESSION_KEY`, `KUMHOGO_VNPAY_AUTH_ADMIN_KEY` |

Vercel cần các biến theo đúng môi trường triển khai. Luồng VNPay chạy tại `/dat-ve-online` trên website chính và dùng Supabase Sandbox riêng. Xem [cấu hình thanh toán và IPN](docs/PASSENGER_PAYMENTS.md). Mã bí mật của Google, Gemini, VNPay và mật khẩu database chỉ đặt trong cấu hình bảo mật của môi trường phù hợp.

## Cấu trúc repository

| Thư mục | Nội dung |
|---|---|
| `app/` | Website khách, cổng quản lý, xác thực và route API Next.js |
| `lib/` | Kiểm tra dữ liệu đầu vào, hồ sơ, vé, chatbot, tích hợp Supabase và thanh toán |
| `modules/` | Domain, application service và adapter cho nền tảng pilot hàng hóa |
| `db/` và `scripts/` | SQL migrations, Drizzle schema, seed và công cụ database |
| `tests/` | Unit, contract, schema và kiểm thử tích hợp PostgreSQL |

## Nền tảng pilot hàng hóa

Bản Vercel công khai dùng `KSOPS_MODE=demo` hoặc giá trị mặc định. Chế độ này dùng Supabase Auth và PostgreSQL cho các chức năng đặt vé và quản lý đã triển khai. Chế độ `pilot` bổ sung Auth0, principal/role/scope nội bộ và API hàng hóa trên PostgreSQL. Cần cấu hình và nghiệm thu riêng trước khi vận hành pilot. [Kiến trúc](docs/ARCHITECTURE.md) · [Đánh giá production](docs/PRODUCTION_READINESS.md)

## Quyền riêng tư

- Dữ liệu trình diễn do nhóm tự tạo và dùng trong môi trường của dự án.
- Giữ kín khóa, dữ liệu khách hàng, giấy tờ, hành trình GPS và bản sao cơ sở dữ liệu.
- Trang quản lý kiểm tra vai trò ở server. Tra cứu vé công khai cần cả số điện thoại và mã vé. Khách có thể gửi yêu cầu hỗ trợ ẩn danh.
- Cổng VNPay đang dùng thông tin Sandbox. Ứng dụng không lưu thông tin thẻ.

## Tài liệu

- [Enterprise Blueprint 12–15 tháng](docs/ENTERPRISE_BLUEPRINT.md)
- [Kế hoạch pilot](docs/DEVELOPMENT_PLAN.md)
- [Ma trận RBAC](docs/RBAC_MATRIX.md)
- [Kiến trúc hiện tại và mục tiêu](docs/ARCHITECTURE.md)
- [API v1](docs/API_SPEC.md)
- [Chiến lược kiểm thử](docs/TEST_PLAN.md)
- [Production Readiness](docs/PRODUCTION_READINESS.md)
- [Pilot Runbook](docs/RUNBOOK_PILOT.md)
- [Bảo mật và threat model](docs/SECURITY.md)

## Quy trình đóng góp

1. Pull request phải có acceptance criteria, dữ liệu synthetic và hướng dẫn kiểm thử.
2. CI typecheck, lint, test, build, dependency audit và PostgreSQL integration phải đạt.
3. Thay đổi permission, migration, Auth0 hoặc workflow cần review độc lập.
4. Không merge khi có security finding critical/high, thiếu authorization negative test hoặc thiếu rollback plan.
5. Không sửa migration đã được áp dụng; dùng migration mới theo expand → migrate → contract.

## Giới hạn sử dụng

Dự án chưa được phê duyệt để thay thế hệ thống doanh nghiệp. Go-live chỉ được xem xét sau khi hoàn tất toàn bộ gate trong [Production Readiness](docs/PRODUCTION_READINESS.md), diễn tập [Pilot Runbook](docs/RUNBOOK_PILOT.md) và có chữ ký của Product, Operations, Security/Data, Legal và Platform owner.
