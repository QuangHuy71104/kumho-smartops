# Vận hành lịch xe và bán vé

## Chuẩn bị cơ sở dữ liệu

Áp dụng các migration theo thứ tự đến `0030_transport_operations.sql` trên cơ sở dữ liệu chính. Kiểm tra lịch sử migration bằng `npm run db:migrate:status` với kết nối quản trị `MIGRATION_DATABASE_URL`. Ứng dụng dùng `DATABASE_URL`. Dữ liệu VNPay Sandbox được xử lý riêng.

Tệp `db/imports/2026-12-kumho.sql` ghi nhận giờ tuyến TP.HCM ⇄ Buôn Ma Thuột theo [bảng giờ Kumho Samco](https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/). Khoảng 15–31/12/2026 là khoảng ngày được chọn để lập lịch dự kiến. Không suy ra số chỗ trống hoặc cam kết khai thác từng ngày từ bảng giờ. Khóa duy nhất theo chiều, ngày và giờ chống nhập lặp. Tệp không tạo vé, xe hoặc ca tài xế.

## Mở chuyến

1. Trong **Phân quyền nhân viên**, quản lý tổng chọn vai trò cho tài khoản email nội bộ. Vào **Chi nhánh và nhân viên** để gán chi nhánh và liên kết tài khoản tài xế với hồ sơ lái xe. Tài xế chỉ nhận chuyến gắn với ca của mình. Phân quyền chi nhánh áp dụng cho quy trình phân công, cập nhật xe và vận hành. Các danh sách cũ vẫn có thể hiển thị dữ liệu nhiều chi nhánh theo quyền phân hệ.
2. Kiểm tra tình trạng xe, số chỗ, ca trực và giấy phép thực tế. Tạo hoặc chỉnh ca ở **Tài xế → Ca làm**.
3. Mở **Tổng quan → Vận hành chuyến**, chọn ngày và nhấn **Phân công** tại giờ dự kiến. Kiểm tra giờ đến, giá, loại xe và sơ đồ ghế với nhà xe. Chỉ xác nhận khi đúng. Hệ thống kiểm tra ca bao trùm cả chặng qua đêm, hạn giấy phép và lịch trùng xe hoặc tài xế.
4. Nếu giá hoặc lộ trình khác bảng giờ, dùng **Quản lý lịch chạy** để nhập trực tiếp hoặc nhập CSV. Tải mẫu từ trang nhập. Sau khi nhập hoặc sửa, phân công xe và ca trước khi bán. Các giờ dự kiến chưa xác nhận được hiển thị tách riêng ở **Lịch trình** và **Đặt vé**.
5. Tài xế nhận chuyến, mở đón khách từ 90 phút trước giờ đi, quét vé đúng chuyến và xác nhận khởi hành từ giờ ghi trên lịch. Khi tài xế bật chia sẻ và giữ trang mở, hành khách có vé đã thanh toán xem được vị trí cập nhật trong ba phút gần đây. Kết thúc chuyến xóa vị trí và cập nhật số km.

## Ngoại lệ và thu chi

- Báo sự cố sẽ tạm ngừng bán. Điều hành ghi cách xử lý, đóng sự cố và kiểm tra trước khi mở lại. Muốn hủy chuyến có vé, quản lý tổng cần ngừng bán, xử lý các giao dịch đang đối soát, kiểm tra vé đã quét và chuyển các vận đơn trước khi xác nhận hủy.
- Mở ca trong **Sổ quỹ** trước khi thu hoặc hoàn tiền mặt. Sau khi đóng ca, người khác có quyền kế toán hoặc quản lý tổng xác nhận bàn giao. Khi số đếm khác sổ, cần ghi giải thích.
- **Đối soát và chi phí** tách cước hàng khỏi tiền COD. Với vé đã thu bị hủy, kế toán ghi số tiền và mã tham chiếu sau khi hoàn tiền bên ngoài hệ thống. Ghi nhận trên KSOps không chuyển tiền qua ngân hàng.
- Đánh giá chỉ ghi một lần cho mỗi vé đã thanh toán, đã quét và hoàn thành. Mỗi 10.000 đồng tiền vé hợp lệ trong 12 tháng tương ứng một điểm, loại trừ phí trung chuyển. Hạng Silver, Gold và Platinum lần lượt từ 200, 500 và 1.000 điểm. Quản lý tạo ưu đãi riêng. Mã áp dụng cho giỏ một chuyến trả tại quầy và tiêu hao khi đặt thành công.
- Dự báo sử dụng trung bình của ít nhất bảy chuyến trong 60 ngày. Ước tính bảo dưỡng yêu cầu lịch sử công tơ mét ít nhất bảy ngày. Đây là các ước tính thống kê, chưa có mô hình học máy.

## Thông báo và kiểm tra

Thông báo trong tài khoản hoạt động qua cơ sở dữ liệu. Để gửi email, cấu hình riêng các biến máy chủ `RESEND_API_KEY`, `ALERT_FROM` và `ALERT_JOB_SECRET`. Dùng địa chỉ gửi đã được xác thực. Bộ lập lịch riêng gọi `POST /api/internal/alerts` với `Authorization: Bearer <ALERT_JOB_SECRET>`. Mỗi lần xử lý tối đa 10 thông báo trong 23 giờ gần nhất. Theo dõi mã phản hồi và xử lý lỗi gửi trước khi phát lại. Không đặt khóa vào mã nguồn.

- `npm run check` kiểm tra TypeScript, ESLint và bộ kiểm thử Node.
- `npm run test:operations` dùng kết nối PostgreSQL được cấu hình, tạo bảng tạm và rollback khi kết thúc. Nếu thiếu kết nối, bài thử được bỏ qua.
- Chạy `npm run build`, sau đó `npm run test:e2e`. Dùng Chromium của Playwright hoặc đặt `E2E_BROWSER=chrome` khi máy đã cài Chrome. Đặt `E2E_CALENDAR_DAY` thành ngày còn cả hai chiều dự kiến để kiểm tra thêm lịch. Mặc định chạy ứng dụng cục bộ trên cổng 3318.
