"use client";

import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { formatDemoPrice, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import styles from "../public.module.css";
import page from "../secondary.module.css";

type CustomerOrder = {
  id: string;
  status: string;
  total_amount: number | string;
  items: { tripId: string; routeLabel: string; date: string; departure: string; seats: string[]; status: string | null }[];
};

export default function CustomerOrders() {
  const t = translator(usePublicLanguage());
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState({ code: "", attempt: 0 });
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const endpoint = search.code ? `/api/customer/orders?${new URLSearchParams({ code: search.code })}` : "/api/customer/orders";
    void fetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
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
  return <section className={page.history} aria-labelledby="history-heading">
    <div className={`${page.panel} ${page.historyHeading}`}>
      <h2 id="history-heading">{t("Đơn vé của bạn")}</h2>
      <form className={page.ticketSearch} onSubmit={submit}>
        <label><span>{t("Mã đơn")}</span><input type="search" value={query} maxLength={48} pattern={String.raw`\s*[A-Za-z0-9\-]*\s*`} onChange={(event) => setQuery(event.target.value)} placeholder={t("Nhập mã đơn")} autoComplete="off" /></label>
        <button className={styles.primary} type="submit">{t("Tra cứu")}</button>
        {search.code ? <button className={styles.secondary} type="button" onClick={() => { setQuery(""); loadOrders(""); }}>{t("Xóa bộ lọc")}</button> : null}
      </form>
    </div>
    {error ? <div className={page.panel}>
      <p role="alert">{t("Không thể tải vé. Vui lòng kiểm tra mã đơn hoặc thử lại.")}</p>
      <button className={styles.secondary} type="button" onClick={() => loadOrders(search.code)}>{t("Thử lại")}</button>
    </div> : orders === null ? <p className={page.stateBox} role="status">{t("Đang tải vé…")}</p> : orders.length ? <ul className={page.orderList}>{orders.map((order) => <li className={page.orderCard} key={order.id}>
      <div className={page.orderHeading}>
        <div><span>{t("Mã đơn")}</span><h3>{order.id}</h3></div>
        <span className={page.orderStatus} data-status={order.status}>{t(order.status)}</span>
      </div>
      <ul className={page.tripList}>{order.items.map((item) => <li key={item.tripId}>
        <div className={page.tripHeading}><strong>{t(item.routeLabel)}</strong>{item.status === "Đã hủy" ? <span className={page.orderStatus} data-status={item.status}>{t(item.status)}</span> : null}</div>
        <dl className={page.tripDetails}>
          <div><dt>{t("Khởi hành")}</dt><dd>{item.departure.slice(0, 5)} · {formatTravelDate(item.date)}</dd></div>
          <div><dt>{t("Ghế")}</dt><dd>{item.seats.join(", ")}</dd></div>
        </dl>
      </li>)}</ul>
      {Number.isFinite(Number(order.total_amount)) ? <div className={page.orderTotal}><span>{t("Tổng tiền")}</span><strong>{formatDemoPrice(Number(order.total_amount))}</strong></div> : null}
    </li>)}</ul> : search.code ? <p className={page.stateBox} role="status">{t("Không tìm thấy mã đơn phù hợp trong tài khoản này.")}</p> : <div className={page.panel}>
      <p role="status">{t("Bạn chưa có đơn đặt vé.")}</p><Link className={styles.primary} href="/dat-ve">{t("Tìm chuyến xe")}</Link>
    </div>}
  </section>;
}
