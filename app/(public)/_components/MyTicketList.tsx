"use client";

import CancelTicket from "./CancelTicket";
import TicketLink from "./TicketLink";
import { useState } from "react";
import type { listMyTickets, MyTicketGroup } from "../../../lib/customer-orders";
import { formatDemoPrice, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import { translator } from "../_lib/language";
import styles from "../public.module.css";
import page from "../secondary.module.css";
import BoardingPasses from "./BoardingPasses";
import { usePublicLanguage } from "./PublicPreferences";
import TicketStatus from "./TicketStatus";

const groups = [
  { id: "paid", label: "Đã thanh toán" },
  { id: "unpaid", label: "Chưa thanh toán" },
  { id: "refund", label: "Hoàn tiền" },
  { id: "other", label: "Vé khác" },
] as const satisfies { id: MyTicketGroup; label: string }[];

type Ticket = ReturnType<typeof listMyTickets>[number];

function MyTicketCard({ entry, t }: { entry: Ticket; t: ReturnType<typeof translator> }) {
  const [showPasses, setShowPasses] = useState(false);
  const { orderId, ticket, status, method, detailHref, paymentHref, viaVNPaySession, passes } = entry;
  return <article className={page.orderCard}>
    <header className={page.orderHeading}>
      <div><span>{orderId}</span><h3>{t(ticket.routeLabel)}</h3></div>
      <TicketStatus status={status} t={t} />
    </header>
    <div className={page.ticketDetailBody}>
      <dl className={page.ticketFacts}>
        <div><dt>{t("Khởi hành")}</dt><dd>{ticket.departure.slice(0, 5)} · {formatTravelDate(ticket.date)}</dd></div>
        <div><dt>{t("Ghế")}</dt><dd>{ticket.seats.join(", ")}</dd></div>
        <div><dt>{t("Phương thức thanh toán")}</dt><dd>{t(method)}</dd></div>
        <div><dt>{t("Số tiền")}</dt><dd>{formatDemoPrice(Number(ticket.lineTotal))}</dd></div>
        {ticket.refundAmount != null && <div><dt>{t("Số tiền đã hoàn")}</dt><dd>{formatDemoPrice(Number(ticket.refundAmount))}</dd></div>}
      </dl>
      {entry.upcoming && !entry.canCancel && (status === "Thành công" || status === "Chờ thanh toán") &&
        <p className={page.ticketPolicy}>{t("Vé này không thể tự hủy. Mở Chi tiết vé để xem điều kiện và liên hệ hỗ trợ.")}</p>}
      {ticket.refundStatus === "pending" && <p className={page.ticketPolicy}>{t("Vé đã hủy. Nhân viên đang đối soát số tiền hoàn. Xem kết quả tại Chi tiết vé.")}</p>}
      {ticket.refundStatus && method === "VNPay" && <p className={page.ticketPolicy}>{t("VNPay Sandbox chỉ ghi nhận trạng thái hoàn tiền, không chuyển tiền thật.")}</p>}
      <div className={page.ticketActions}>
        {passes.length ? <button type="button" className={styles.primary} aria-expanded={showPasses} onClick={() => setShowPasses(!showPasses)}>
          {t(showPasses ? "Ẩn mã QR" : "Mở vé lên xe")}
        </button> : null}
        {paymentHref ? <TicketLink href={paymentHref} viaVNPaySession={viaVNPaySession}
          label={t(status === "Giao dịch đang xử lý" ? "Kiểm tra giao dịch" : "Xem và thanh toán")} /> : null}
        <TicketLink href={detailHref} viaVNPaySession={viaVNPaySession} label={t("Chi tiết vé")} />
        {entry.canCancel && ticket.bookingId && <CancelTicket bookingId={ticket.bookingId} paid={status === "Thành công"}
          viaVNPaySession={viaVNPaySession} sandbox={method === "VNPay"} seatCount={ticket.seats.length} />}
      </div>
      {showPasses ? <BoardingPasses passes={passes} /> : null}
    </div>
  </article>;
}

export default function MyTicketList({ tickets }: { tickets: Ticket[] }) {
  const t = translator(usePublicLanguage());
  const [filter, setFilter] = useState<MyTicketGroup | "all">("all");
  const grouped = Map.groupBy(tickets, ({ group }) => group);
  const filters = [{ id: "all", label: "Tất cả" } as const, ...groups];
  return <>
    <div className={page.myTicketTabs} role="group" aria-label={t("Lọc theo trạng thái vé")}>
      {filters.map(({ id, label }) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
        {t(label)} <span>{id === "all" ? tickets.length : grouped.get(id)?.length ?? 0}</span>
      </button>)}
    </div>
    {filter !== "all" && !grouped.has(filter) ? <p className={page.stateBox} role="status">{t("Không có vé trong mục này.")}</p> : null}
    {groups.filter(({ id }) => (filter === "all" || filter === id) && grouped.has(id)).map(({ id, label }) => (
      <section key={id} className={page.myTicketGroup} aria-labelledby={`tickets-${id}`}>
        <h2 id={`tickets-${id}`}>{t(label)}</h2>
        {grouped.get(id)?.map((entry) => <MyTicketCard key={`${entry.viaVNPaySession}-${entry.orderId}-${entry.ticket.tripId}`} entry={entry} t={t} />)}
      </section>
    ))}
  </>;
}
