"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { TICKET_STATUSES, ticketDetailHref, ticketStatus, type CustomerOrder } from "../../../lib/customer-orders";
import { formatDemoPrice, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import OrderCard from "./OrderCard";
import TicketStatus from "./TicketStatus";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export default function CustomerOrders({ recent = false }: { recent?: boolean }) {
  const t = translator(usePublicLanguage());
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState({ code: "", attempt: 0 });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [date, setDate] = useState("");
  const [route, setRoute] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const endpoint = search.code ? `/api/customer/orders?${new URLSearchParams({ code: search.code })}` : "/api/customer/orders";
    void fetch(bookingPath(endpoint), { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result: { orders: CustomerOrder[] } = await response.json();
      if (!Array.isArray(result.orders)) throw new Error();
      if (!controller.signal.aborted) setOrders(result.orders);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [search]);

  function loadOrders(code: string) {
    setError(false);
    setOrders(null);
    setSearch((previous) => ({ code, attempt: previous.attempt + 1 }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    loadOrders(query.trim().toUpperCase());
  }
  const ticketRows = orders?.flatMap((order) => order.items.map((ticket) => ({
    order, ticket, currentStatus: ticketStatus(ticket, order.online_status, order.serverTime),
  }))).filter(({ ticket, currentStatus }) => (
    (!status || status === currentStatus) && (!date || ticket.date === date)
    && (!route || t(ticket.routeLabel).toLowerCase().includes(route.toLowerCase().trim()))
  ));
  const resultCount = recent ? orders?.length : ticketRows?.length;
  const hasFilters = search.code || status || date || route;

  return <section className={page.history} aria-labelledby="history-heading">
    <div className={`${page.panel} ${page.historyHeading}`}>
      <h2 id="history-heading">{t(recent ? "Đơn gần đây" : "Đơn vé của bạn")}</h2>
      {recent ? <Link href="/lich-su-mua-ve" className={page.textLink}>{t("Lịch sử mua vé") + " →"}</Link> : <form className={page.historyFilters} onSubmit={submit}>
        <label><span>{t("Mã đơn")}</span><input type="search" value={query} maxLength={48} pattern={String.raw`\s*[A-Za-z0-9\-]*\s*`} onChange={(event) => setQuery(event.target.value)} placeholder={t("Nhập mã đơn")} autoComplete="off" /></label>
        <label><span>{t("Ngày đi")}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label><span>{t("Tuyến đường")}</span><input type="search" value={route} onChange={(event) => setRoute(event.target.value)} /></label>
        <label><span>{t("Trạng thái vé")}</span><select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t("Tất cả")}</option>
          {TICKET_STATUSES.map((option) => <option key={option} value={option}>{t(option)}</option>)}
        </select></label>
        <div className={page.filterActions}>
          <button className={styles.primary} type="submit">{t("Tìm đơn")}</button>
          {hasFilters ? <button className={styles.secondary} type="button" onClick={() => { setQuery(""); setDate(""); setRoute(""); setStatus(""); loadOrders(""); }}>{t("Xóa bộ lọc")}</button> : null}
        </div>
      </form>}
    </div>
    {error ? <div className={page.panel}>
      <p role="alert">{t("Không thể tải vé. Vui lòng kiểm tra mã đơn hoặc thử lại.")}</p>
      <button className={styles.secondary} type="button" onClick={() => loadOrders(search.code)}>{t("Thử lại")}</button>
    </div> : orders === null ? <p className={page.stateBox} role="status">{t("Đang tải vé…")}</p> : resultCount ? recent
      ? <ul className={page.orderList}>{orders.slice(0, 3).map((order) => <li key={order.id}><OrderCard order={order} t={t} account /></li>)}</ul>
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The region scrolls horizontally on narrow screens.
      : <div className={page.ticketTableScroll} role="region" aria-label={t("Bảng lịch sử mua vé")} tabIndex={0}>
        <table className={page.ticketTable}>
          <caption className={styles.srOnly}>{t("Bảng lịch sử mua vé")}</caption>
          <thead><tr>{["Mã đơn", "Tuyến đường", "Khởi hành", "Số chỗ", "Số tiền", "Trạng thái vé", "Chi tiết vé"].map((label) => (
            <th key={label} scope="col">{t(label)}</th>
          ))}</tr></thead>
          <tbody>{ticketRows?.map(({ order, ticket, currentStatus }) => <tr key={`${order.id}-${ticket.tripId}`}>
            <th scope="row">{order.id}</th>
            <td><strong>{t(ticket.routeLabel)}</strong><small>{t(ticket.paymentMethod ?? order.payment_method)}</small></td>
            <td>{formatTravelDate(ticket.date)}<small>{ticket.departure.slice(0, 5)}</small></td>
            <td>{ticket.seats.length}</td>
            <td className={page.ticketAmount}>{formatDemoPrice(Number(ticket.lineTotal))}</td>
            <td><TicketStatus status={currentStatus} t={t} /></td>
            <td><Link className={page.textLink} href={ticketDetailHref(order.id, ticket.bookingId)} aria-label={t("Xem thêm vé {code}", { code: ticket.bookingId ?? order.id })}>{t("Xem thêm")}</Link></td>
          </tr>)}</tbody>
        </table>
      </div> : hasFilters ? <p className={page.stateBox} role="status">{t("Không tìm thấy đơn phù hợp trong tài khoản này.")}</p> : <div className={page.panel}>
      <p role="status">{t("Bạn chưa có đơn đặt vé.")}</p><Link className={styles.primary} href="/dat-ve">{t("Tìm chuyến xe")}</Link>
    </div>}
  </section>;
}
