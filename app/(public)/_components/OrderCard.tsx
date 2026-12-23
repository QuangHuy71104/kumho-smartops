import TicketLink from "./TicketLink";
import { paymentMethod, ticketDetailHref, ticketStatus, type CustomerOrder } from "../../../lib/customer-orders";
import { formatDemoPrice, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import type { translator } from "../_lib/language";
import page from "../secondary.module.css";
import TicketStatus from "./TicketStatus";

export default function OrderCard({ order, t, account = false }: {
  order: CustomerOrder;
  t: ReturnType<typeof translator>;
  account?: boolean;
}) {
  const status = order.expired ? "Đã hết hạn thanh toán" : order.status;
  return <article className={page.orderCard}>
    <div className={page.orderHeading}>
      <div><span>{t("Mã đơn")}</span><h3>{order.id}</h3></div>
      <span className={page.orderStatus} data-status={order.expired ? "Đã hủy" : order.status}>{t(status)}</span>
    </div>
    <ul className={page.tripList}>{order.items.map((item) => <li key={item.tripId}>
      <div className={page.tripHeading}><strong>{t(item.routeLabel)}</strong><TicketStatus status={ticketStatus(item, order.online_status, order.serverTime)} t={t} /></div>
      <dl className={page.tripDetails}>
        <div><dt>{t("Khởi hành")}</dt><dd>{item.departure.slice(0, 5)} · {formatTravelDate(item.date)}</dd></div>
        <div><dt>{t("Ghế")}</dt><dd>{item.seats.join(", ")}</dd></div>
        {Number(item.transferFee) > 0 ? <div><dt>{t("Phí trung chuyển")}</dt><dd>{formatDemoPrice(Number(item.transferFee))}</dd></div> : null}
        {item.transferAddress ? <div><dt>{t("Địa chỉ trung chuyển")}</dt><dd>{item.transferAddress}</dd></div> : null}
      </dl>
    </li>)}</ul>
    <div className={page.orderTotal}>
      <span>{t(order.payment_status)} · {t(order.items.length ? paymentMethod(order.items[0], order) : order.payment_method)}</span>
      <strong>{formatDemoPrice(Number(order.total_amount))}</strong>
    </div>
    {account ? <TicketLink className={page.textLink} viaVNPaySession={order.viaVNPaySession} href={ticketDetailHref(order.id)} label={t("Xem thêm") + " →"} /> : null}
    {account && !order.counterChannel && order.status === "Chờ thanh toán" && (!order.expired || order.online_status === "pending" || order.online_status === "review") ? <TicketLink className={page.textLink} viaVNPaySession={order.viaVNPaySession} href={`/thanh-toan?don=${order.id}`} label={t("Xem và thanh toán") + " →"} /> : null}
  </article>;
}
