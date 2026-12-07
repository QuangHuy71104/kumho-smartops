import type { Metadata } from "next";
import Link from "next/link";
import { ORDER_CODE } from "../../../lib/customer-orders";
import { demoPaymentsEnabled } from "../../../lib/demo-payments";
import { readCustomerOrders } from "../../../lib/server/db/customer-orders";
import { onePayConfig } from "../../../lib/server/payments/onepay";
import { vnPayConfig } from "../../../lib/server/payments/vnpay";
import { customerLoginHref } from "../../../lib/supabase/customer-return";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { formatDemoPrice, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import OrderCard from "../_components/OrderCard";
import OrderPaymentActions from "../_components/OrderPaymentActions";
import { DemoPaymentQr } from "../_components/DemoPayment";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = { title: "Thanh toán vé", robots: { index: false, follow: false } };
const wallets = ["MoMo", "VNPAY", "ZaloPay", "ShopeePay", "Mobile Banking"];

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function PaymentPage({ searchParams }: { searchParams: Promise<{ don?: string | string[] }> }) {
  const [t, query, user] = await Promise.all([publicTranslator(), searchParams, getCurrentAppUser().catch(() => null)]);
  const code = typeof query.don === "string" && ORDER_CODE.test(query.don) ? query.don : null;
  const order = code && user ? (await readCustomerOrders({ userId: user.id, code, exact: true }))[0] : null;
  const next = code ? `/thanh-toan?don=${code}` : "/gio-ve";
  const firstUnpaidTrip = order?.items.filter((item) => item.status === "Đã giữ chỗ" && item.paymentStatus === "Chưa thanh toán")
    .sort((left, right) => `${left.date}${left.departure}`.localeCompare(`${right.date}${right.departure}`))[0];
  const demo = demoPaymentsEnabled();
  const eligible = !!order && Number(order.balance) > 0
    && order.items.every((item) => item.status !== "Đã giữ chỗ" || item.paymentStatus === "Chưa thanh toán");
  const qrEnabled = !demo && !!onePayConfig() && eligible;
  const vnPayEnabled = eligible && !!vnPayConfig();
  const cash = order?.payment_method === "Tiền mặt";
  const onlinePending = order?.online_status === "pending";
  const vnPayPending = onlinePending && order?.online_mode === "vnpay_sandbox";
  const review = order?.online_status === "review";

  return <>
    <section className={page.masthead}>
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div><h1>{t("Thanh toán vé")}</h1><p>{t("Xem đơn vé và kiểm tra tình trạng thanh toán.")}</p></div>
        <Link href="/gio-ve" className={page.mastheadAction}>{t("Về giỏ vé") + " →"}</Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.accountGrid}`}>
      {order ? <>
        <OrderCard order={order} t={t} />
        <section className={page.panel} aria-labelledby="payment-heading">
          <h2 id="payment-heading">{t(review ? "Đang đối soát thanh toán" : order.payment_status)}</h2>
          {review ? <p>{t("Cần kiểm tra giao dịch với bộ phận hỗ trợ. Vui lòng giữ mã đơn.")}</p>
            : order.status === "Đã xác nhận" ? <p>{t("Thanh toán đã được xác nhận. Hãy giữ mã đơn để nhận vé.")}</p>
              : order.status === "Đã hủy" ? <p>{t("Đơn vé đã hủy. Liên hệ hỗ trợ nếu bạn đã thanh toán.")}</p>
                : onlinePending ? <p>{t(vnPayPending ? "Hệ thống đang chờ xác nhận từ VNPay Sandbox."
                  : demo ? "Chờ kết quả thanh toán thử." : "Hệ thống đang chờ kết quả từ OnePay. Nếu đã trả tiền, hãy cập nhật trạng thái trước khi thử lại.")}</p>
                  : order.expired ? <p>{t("Thời hạn thanh toán đã qua. Liên hệ hỗ trợ nếu bạn cần kiểm tra đơn.")}</p>
                    : <>
                      <p>{t("Số tiền còn phải trả")} <strong>{formatDemoPrice(Number(order.balance))}</strong></p>
                      {order.online_status === "failed" ? <p role="status">{t("Giao dịch QR trước chưa thành công.")}</p> : null}
                      {cash ? <>
                        <h3>{t("Tiền mặt tại quầy")}</h3>
                        <ol className={page.paymentSteps}>
                          <li>{t("Đến quầy nhà xe tại điểm đón của chuyến đầu tiên cần thanh toán trước giờ khởi hành.")}</li>
                          {firstUnpaidTrip ? <li>{firstUnpaidTrip.departure.slice(0, 5)} · {formatTravelDate(firstUnpaidTrip.date)}{firstUnpaidTrip.pickupPoint ? ` · ${t(firstUnpaidTrip.pickupPoint)}` : ""}</li> : null}
                          <li>{t("Đọc mã đơn và số điện thoại đặt vé. Nhân viên sẽ thu tiền và xác nhận trên hệ thống.")}</li>
                        </ol>
                      </> : null}
                      {qrEnabled ? <>
                        <h3>{t("Quét QR qua OnePay")}</h3>
                        <p>{t("Mở OnePay để tạo mã QR cho đúng số tiền của đơn. Ứng dụng khả dụng sẽ hiện trên cổng thanh toán.")}</p>
                        <ul className={page.paymentList}>{wallets.map((wallet) => <li key={wallet}>{wallet}</li>)}</ul>
                      </> : null}
                    </>}
          {order.status === "Chờ thanh toán" && !review ? <>
            {demo && eligible && !order.expired && !onlinePending ? <div className={page.demoPayment}>
              <h3>VNPay Sandbox</h3>
              <p>{t(vnPayEnabled ? "Mở cổng VNPay để thanh toán thử. Giao dịch không thu tiền thật."
                : "Cần kết nối tài khoản VNPay Sandbox để sử dụng phương thức này.")}</p>
            </div> : null}
            <OrderPaymentActions orderId={order.id} qrEnabled={qrEnabled} vnPayEnabled={vnPayEnabled} vnPayPending={vnPayPending}
              onlinePending={onlinePending} cash={cash} expired={order.expired} />
            {demo && eligible && !order.expired && !vnPayPending ? <DemoPaymentQr orderId={order.id} /> : null}
          </> : null}
          {order.status === "Đã xác nhận" ? <Link className={styles.primary} href="/ve-cua-toi">{t("Mở vé lên xe")}</Link> : null}
          <Link className={page.textLink} href="/lien-he#request-heading">{t("Liên hệ hỗ trợ") + " →"}</Link>
        </section>
      </> : <section className={page.panel}>
        <p>{t(code && !user ? "Đăng nhập để xem tình trạng thanh toán của các đơn đã đặt." : "Không tìm thấy đơn vé trong tài khoản này.")}</p>
        {code && !user ? <Link className={styles.primary} href={customerLoginHref(next)}>{t(demo ? "Vào bản dùng thử" : "Đăng nhập bằng Google")}</Link>
          : <Link className={styles.primary} href="/lich-su-mua-ve">{t("Lịch sử mua vé")}</Link>}
      </section>}
    </div>
  </>;
}
