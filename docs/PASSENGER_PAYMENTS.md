# Thanh toán vé KumhoGo

Khách chọn ghế vào giỏ, nhập số điện thoại và xác nhận đặt vé. Hệ thống tạo mã đơn `KGO-…` để theo dõi trong Lịch sử mua vé hoặc tra cứu cùng số điện thoại đã nhập.

## Thu tiền mặt

Khách đưa mã đơn và số điện thoại tại quầy nhà xe trước giờ khởi hành của chuyến đầu tiên cần thanh toán. Manager mở **Vé xe**, tìm theo mã đơn, mở chi tiết và kiểm tra số tiền còn phải thu. Sau khi nhận tiền, chọn **Xác nhận đã thu tiền mặt cả đơn**. Trang thanh toán và lịch sử sẽ hiển thị kết quả khi khách tải lại.

## Kích hoạt OnePay

1. Đăng ký tài khoản merchant OnePay có phương thức QR dành cho ứng dụng ngân hàng và ví điện tử. Các ứng dụng khách có thể dùng phụ thuộc vào cấu hình OnePay của merchant.
2. Đăng ký URL nhận IPN `https://kumho-smartops.vercel.app/api/customer/payments/onepay/ipn` với OnePay. URL trả khách về là `https://kumho-smartops.vercel.app/api/customer/payments/onepay/return`.
3. Áp dụng migration `0014_passenger_order_payments.sql` và cấu hình các biến môi trường ở Vercel Production.

| Biến | Giá trị |
| --- | --- |
| `ONEPAY_MODE` | `live` |
| `ONEPAY_ORIGIN` | `https://kumho-smartops.vercel.app` |
| `ONEPAY_MERCHANT` | Merchant ID |
| `ONEPAY_ACCESS_CODE` | Access Code |
| `ONEPAY_HASH_KEY` | Khóa chữ ký dạng hex |
| `ONEPAY_QUERY_USER` | Tên đăng nhập QueryDR |
| `ONEPAY_QUERY_PASSWORD` | Mật khẩu QueryDR |

Dùng thông tin OnePay cấp cho môi trường tương ứng. Để kiểm thử với `ONEPAY_MODE=sandbox`, dùng tên miền thử nghiệm HTTPS và cơ sở dữ liệu riêng. Vercel Production chỉ mở luồng thanh toán với cấu hình `live` hoàn chỉnh.

Khi cổng hoạt động, khách dùng **Mở mã QR thanh toán** để được chuyển đến OnePay. OnePay xác nhận giao dịch qua IPN. Nếu kết quả về chậm, khách có thể dùng **Kiểm tra giao dịch** tại trang thanh toán. Các đơn cần đối soát thủ công nằm trong `passenger_order_payments` với trạng thái `review` và mã giao dịch OnePay.

[Tài liệu tích hợp OnePay](https://mtf.onepay.vn/developer/resource/documents/docx/introduction_merchant_integration.pdf) · [Các ứng dụng hỗ trợ quét QR](https://onepay.vn/documents/2024.11_OnePay_Huong_dan_thanh_toan.pdf#page=3)

## Trình diễn thanh toán thử

Bản Vercel Preview dùng một project Supabase riêng có bật đăng nhập khách ẩn danh. Áp dụng các migration và dữ liệu mẫu vào project thử. Trong môi trường Preview của nhánh demo, đặt `KUMHOGO_DEMO_PROJECT_REF` bằng mã project Supabase thử, cùng `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` của project đó.

Khách vào bản dùng thử, đặt chỗ và mở mã QR thanh toán. Có thể quét bằng điện thoại hoặc mở trang QR trên cùng thiết bị. Kết quả **Thử thất bại** giữ đơn ở trạng thái chờ thanh toán. **Thử thành công** cập nhật đơn và cấp vé lên xe trong **Vé của tôi**. Mỗi phiên thử hết hạn sau 10 phút.

## Hủy vé và ghi nhận hoàn tiền

Khách có thể tự hủy vé của từng chuyến trong lịch sử mua vé. Hạn hủy là 2 giờ trước giờ khởi hành đối với vé chưa thanh toán và 24 giờ đối với vé đã thanh toán. Khi hủy thành công, tất cả chỗ trên vé của chuyến đó được mở bán lại.

Vé đã thanh toán chuyển sang **Đang hoàn tiền**. Tại **Vé xe**, manager lọc **Đang hoàn tiền**, mở chi tiết và đối chiếu điều kiện hoàn. Sau khi đã trả tiền cho khách qua kênh thu ban đầu hoặc tại quầy, nhập số tiền thực hoàn và mã giao dịch hoặc số chứng từ rồi bấm **Xác nhận đã hoàn tiền**. Trạng thái **Vé đã hoàn tiền** xuất hiện sau bước ghi nhận này.
