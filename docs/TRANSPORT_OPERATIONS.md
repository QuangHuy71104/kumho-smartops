# Vận hành lịch xe và bán vé

## Chuẩn bị cơ sở dữ liệu

Áp dụng các migration theo thứ tự đến `0031_branch_departure_mail.sql` trên cơ sở dữ liệu chính. Kiểm tra lịch sử migration bằng `npm run db:migrate:status` với kết nối quản trị `MIGRATION_DATABASE_URL`. Ứng dụng dùng `DATABASE_URL`. Dữ liệu VNPay Sandbox được xử lý riêng.

Tệp `db/imports/2026-12-kumho.sql` ghi nhận giờ tuyến TP.HCM ⇄ Buôn Ma Thuột theo [bảng giờ Kumho Samco](https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/). Khoảng 15–31/12/2026 là khoảng ngày được chọn để lập lịch dự kiến. Không suy ra số chỗ trống hoặc cam kết khai thác từng ngày từ bảng giờ. Khóa duy nhất theo chiều, ngày và giờ chống nhập lặp. Tệp không tạo vé, xe hoặc ca tài xế.

## Mở chuyến

1. Trong **Phân quyền nhân viên**, quản lý tổng chọn vai trò cho tài khoản email nội bộ. Vào **Chi nhánh và nhân viên** để gán chi nhánh và liên kết tài khoản tài xế với hồ sơ lái xe. Tài xế chỉ nhận chuyến gắn với ca của mình. Quản lý tổng thấy các chi nhánh. Tài khoản nghiệp vụ cần được gán chi nhánh đang hoạt động. Trong **Chi nhánh và nhân viên → Hồ sơ chưa phân bổ**, kiểm tra và phân bổ các hồ sơ còn thiếu đơn vị. Hệ thống chỉ tự gắn xe và tài xế khi tên nơi làm việc trùng chính xác với duy nhất một chi nhánh cùng tổ chức. Vé trực tuyến đi theo chi nhánh của chuyến. Đơn liên chi nhánh cần quản lý tổng xử lý. Danh mục tuyến và khung giờ chưa phân công dùng chung.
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

## Kiểm đếm trước khi xuất bến

Mở **Vận hành** và chọn chuyến đang đón khách. Quét mã riêng của từng ghế trực tuyến. Có thể xác nhận thủ công ghế bán tại quầy đã thu tiền. Khi khách vắng mặt, đánh dấu từng ghế và kiểm tra lại trước khi xe đi. Nếu khách đến kịp, bỏ dấu vắng rồi xác nhận lên xe. Đánh dấu vắng không tự hủy vé hoặc tạo giao dịch hoàn tiền. Hệ thống chặn xuất bến khi còn ghế chưa xử lý hoặc vận đơn đã nhận chưa lên xe.

## Xuất file

- Trong **Báo cáo**, chọn 7, 30 hoặc 90 ngày rồi tải Excel hoặc PDF theo quyền được cấp. Doanh thu vé tính theo ngày chạy, trừ tiền đã hoàn. Số dư đối soát cộng cước vận đơn đã quyết toán, trừ chi phí chuyến, loại tiền thu hộ.
- Tại **Vận hành**, quản lý và điều phối có thể tải danh sách từng ghế của chuyến, gồm thông tin liên hệ, địa chỉ trung chuyển và trạng thái. Chỉ chia sẻ với người phụ trách. Tại **Đối soát** có thể tải chi phí và số liệu riêng từng chuyến.
- Bảng quản trị có ô tìm kiếm không phân biệt dấu tiếng Việt và phân trang cho danh sách dài. Việc tìm kiếm trong bảng chỉ lọc dữ liệu đã tải.

## Thông báo và kiểm tra

Thông báo trong tài khoản hoạt động độc lập với email. Máy chủ ghi sự kiện thanh toán, đổi chuyến, hủy và hoàn tiền vào hàng đợi cùng giao dịch với vé. Email gửi tới tài khoản Google sở hữu đơn thuộc cơ sở dữ liệu chính. Thư xác nhận vé đã thanh toán đính kèm một ảnh QR cho mỗi ghế còn hiệu lực. Tác vụ nhắc khách trong khoảng 10–120 phút trước giờ chạy và bỏ qua khi đã có sự kiện thanh toán hoặc đổi chuyến trong hai giờ gần nhất. Dữ liệu VNPay Sandbox tách riêng.

1. Trên Vercel Production, cấu hình `RESEND_API_KEY`, `ALERT_FROM` là địa chỉ gửi đã xác thực và `ALERT_JOB_SECRET` là khóa ngẫu nhiên tối thiểu 32 ký tự. Triển khai lại sau khi cập nhật biến. Không ghi khóa vào Git.
2. Lưu cùng giá trị `ALERT_JOB_SECRET` trong Supabase Vault với tên `ksops_alert_job_secret`. Khi sẵn sàng gửi thật, chạy `db/admin/schedule_ticket_mail.sql` trong SQL Editor của dự án chính. Lịch gọi `POST /api/internal/alerts` mỗi 5 phút, dùng pg_cron và pg_net. Có thể dừng bằng `SELECT cron.unschedule('ksops-ticket-notifications')`.
3. Mỗi lượt xử lý tối đa 5 thư vé và 10 thông báo khác. Kiểm tra `public.ticket_mail` với các cột `attempts`, `delivered_at`, `skipped_at`, `last_error`. Thời điểm gửi chỉ xác nhận dịch vụ đã nhận yêu cầu. Hàng đợi thử tối đa 8 lần và bỏ qua thư quá 23 giờ hoặc vé không còn phù hợp. Lỗi 403 cần kiểm tra khóa gọi tác vụ, lỗi 503 cần kiểm tra cấu hình gửi.

- `npm run check` kiểm tra TypeScript, ESLint và bộ kiểm thử Node.
- `npm run test:operations` dùng kết nối PostgreSQL được cấu hình, tạo bảng tạm và rollback khi kết thúc. Nếu thiếu kết nối, bài thử được bỏ qua.
- Chạy `npm run build`, sau đó `npm run test:e2e`. Dùng Chromium của Playwright hoặc đặt `E2E_BROWSER=chrome` khi máy đã cài Chrome. Đặt `E2E_CALENDAR_DAY` thành ngày còn cả hai chiều dự kiến để kiểm tra thêm lịch. Mặc định chạy ứng dụng cục bộ trên cổng 3318.
