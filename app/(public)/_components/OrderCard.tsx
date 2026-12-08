import Link from "next/link";
import { ticketDetailHref, ticketStatus, type CustomerOrder } from "../../../lib/customer-orders";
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
      <span>{t(order.payment_status)} · {t(order.payment_method)}</span>
      <strong>{formatDemoPrice(Number(order.total_amount))}</strong>
    </div>
    {account ? <Link className={page.textLink} href={ticketDetailHref(order.id)}>{t("Xem thêm") + " →"}</Link> : null}
    {account && order.status === "Chờ thanh toán" && (!order.expired || order.online_status === "pending" || order.online_status === "review") ? <Link className={page.textLink} href={`/thanh-toan?don=${order.id}`}>{t("Xem và thanh toán") + " →"}</Link> : null}
  </article>;
}
