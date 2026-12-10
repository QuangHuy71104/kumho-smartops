# Thanh toán vé KumhoGo

Khách chọn ghế vào giỏ, nhập số điện thoại và xác nhận đặt vé. Hệ thống tạo mã đơn `KGO-…` để theo dõi trong Lịch sử mua vé hoặc tra cứu cùng số điện thoại đã nhập.

## Thu tiền mặt

Khách đưa mã đơn và số điện thoại tại quầy nhà xe trước giờ khởi hành của chuyến đầu tiên cần thanh toán. Manager mở **Vé xe**, tìm theo mã đơn, mở chi tiết và kiểm tra số tiền còn phải thu. Sau khi nhận tiền, chọn **Xác nhận đã thu tiền mặt cả đơn**. Trang thanh toán và lịch sử sẽ hiển thị kết quả khi khách tải lại.

Đơn đặt tự động trên website được ghi với phương thức **Tiền mặt** và trạng thái **Chờ thanh toán**. Các đơn này giữ ghế trong cùng kho ghế với các đơn của khách. Tác vụ định kỳ đóng lượt giữ sau 30 phút và mở lại ghế nếu đơn vẫn chờ thanh toán.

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

Bấm **Đặt vé và thanh toán QR** từ trang **Đặt vé** chính. Luồng đặt vé trực tuyến mở dưới `/dat-ve-online` trên cùng tên miền và lưu lượt đặt thử trong project Supabase riêng có bật đăng nhập khách ẩn danh. Giỏ và phiên khách thử có phạm vi riêng. Giao diện hiển thị thông báo **Không thu tiền thật**.

Khách đặt chỗ và mở mã QR chuyển khoản, rồi quét bằng điện thoại hoặc mở trên cùng thiết bị. Bấm **Xác nhận chuyển khoản** để cập nhật đơn thử và cấp vé lên xe trong **Vé của tôi**. Có thể bấm **Hủy giao dịch** để quay lại thiết bị đặt vé và tạo mã mới. Mỗi phiên thử hết hạn sau 10 phút.

Triển khai backend thử dưới dạng Vercel Preview với `NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO=1` lúc build và chạy, cùng `KUMHOGO_DEMO_PROJECT_REF`, `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` của project thử. Gán `kumhogo-booking-runtime.vercel.app` cho deployment này. Trang chính chuyển tiếp `/dat-ve-online` và hai URL phản hồi VNPay đến deployment đó. Trang chính có thể dùng `KUMHOGO_DEMO_PROJECT_REF` để chuyển phiên khách khi truy cập lại liên kết đặt vé cũ.

### Kích hoạt VNPay Sandbox

1. Đăng ký tại [cổng thử nghiệm VNPay](https://pay.vnpaytest.vn/dev-registration). VNPay gửi mã kết nối qua email đăng ký.
2. Trong **Settings → Environment Variables** của project Vercel **kumhogo-payment-demo**, thêm `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` vào môi trường **Preview**. Đặt Hash Secret ở chế độ Sensitive. `VNPAY_ORIGIN` mặc định là `https://kumho-smartops.vercel.app`.
3. Chạy toàn bộ migration còn thiếu trên cơ sở dữ liệu Sandbox. Migration `0018_passenger_vnpay_sandbox.sql` bổ sung giao dịch VNPay. Triển khai lại bản Preview có `NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO=1` và trỏ alias backend thử đến bản đó.
4. Khai báo hai URL sau cho VNPay. IPN xác nhận trạng thái qua máy chủ. Trang Return chuyển khách về đơn thử để xem trạng thái. Khi IPN đến chậm, khách có thể bấm **Kiểm tra giao dịch VNPay** để đối chiếu qua QueryDr.

| URL | Giá trị |
| --- | --- |
| Return | `https://kumho-smartops.vercel.app/api/customer/payments/vnpay/return` |
| IPN | `https://kumho-smartops.vercel.app/api/customer/payments/vnpay/ipn` |

Chọn **Thanh toán qua VNPay** trên đơn thử khi kết nối đã được kích hoạt. Website chỉ xác nhận đơn khi kết quả đã được kiểm tra chữ ký, mã giao dịch, số tiền và thời hạn giữ chỗ. [Tài liệu cổng thanh toán VNPay](https://sandbox.vnpaytest.vn/apis/docs/thanh-toan-pay/pay.html)

### VNPay trong giỏ vé sau khi đăng nhập Google

Khách có thể chọn **Thanh toán qua VNPay** ngay ở giỏ vé chính. KumhoGo xác thực phiên Google hiện tại rồi tạo đơn trong cơ sở dữ liệu Sandbox. Trang **Vé của tôi** hiển thị các vé theo trạng thái và phương thức thanh toán, gồm vé VNPay của cùng tài khoản Google.

Cấu hình `KUMHOGO_VNPAY_SESSION_KEY` bằng cùng một khóa 32 byte mã hóa hex trong Vercel Production của trang chính và Vercel Preview của backend thử. Cấu hình thêm `KUMHOGO_VNPAY_AUTH_ADMIN_KEY` từ project Supabase thử ở Preview. Hai khóa dùng chế độ Sensitive. Backend tạo tài khoản thử theo định danh Google đã xác thực và lưu phiên dưới `/dat-ve-online`.

## Hủy vé và ghi nhận hoàn tiền

Khách có thể tự hủy vé của từng chuyến trong lịch sử mua vé. Hạn hủy là 2 giờ trước giờ khởi hành đối với vé chưa thanh toán và 24 giờ đối với vé đã thanh toán. Khi hủy thành công, tất cả chỗ trên vé của chuyến đó được mở bán lại.

Vé đã thanh toán chuyển sang **Đang hoàn tiền**. Tại **Vé xe**, manager lọc **Đang hoàn tiền**, mở chi tiết và đối chiếu điều kiện hoàn. Sau khi đã trả tiền cho khách qua kênh thu ban đầu hoặc tại quầy, nhập số tiền thực hoàn và mã giao dịch hoặc số chứng từ rồi bấm **Xác nhận đã hoàn tiền**. Trạng thái **Vé đã hoàn tiền** xuất hiện sau bước ghi nhận này.
