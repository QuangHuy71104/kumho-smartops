"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/customer/orders", { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result: { orders: CustomerOrder[] } = await response.json();
      if (!Array.isArray(result.orders)) throw new Error();
      setOrders(result.orders);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  if (error) return <section className={page.panel}>
    <h2 role="alert">Không thể tải lịch sử vé</h2>
    <button className={styles.secondary} type="button" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Thử lại</button>
  </section>;
  if (orders === null) return <div className={page.panel} role="status">Đang tải vé…</div>;
  if (!orders.length) return <section className={page.panel}><h2>Bạn chưa có đơn đặt vé</h2><Link className={styles.primary} href="/dat-ve">Tìm chuyến xe</Link></section>;

  const search = query.trim().toUpperCase();
  const visible = orders.filter((order) => order.id.toUpperCase().includes(search));
  return <section className={page.history} aria-labelledby="history-heading">
    <div className={page.historyHeading}>
      <h2 id="history-heading">Lịch sử đặt vé</h2>
      <label><span>Mã đơn</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo mã đơn" /></label>
    </div>
    {visible.length ? <ul className={page.orderList}>{visible.map((order) => <li className={page.orderCard} key={order.id}>
      <div className={page.orderHeading}>
        <div><span>Mã đơn</span><h3>{order.id}</h3></div>
        <span className={page.orderStatus} data-status={order.status}>{order.status}</span>
      </div>
      <ul className={page.tripList}>{order.items.map((item) => <li key={item.tripId}>
        <div className={page.tripHeading}><strong>{item.routeLabel}</strong>{item.status === "Đã hủy" ? <span className={page.orderStatus} data-status={item.status}>{item.status}</span> : null}</div>
        <dl className={page.tripDetails}>
          <div><dt>Khởi hành</dt><dd>{item.departure.slice(0, 5)} · {formatTravelDate(item.date)}</dd></div>
          <div><dt>Ghế</dt><dd>{item.seats.join(", ")}</dd></div>
        </dl>
      </li>)}</ul>
      {Number.isFinite(Number(order.total_amount)) ? <div className={page.orderTotal}><span>Tổng tiền</span><strong>{formatDemoPrice(Number(order.total_amount))}</strong></div> : null}
    </li>)}</ul> : <p className={page.stateBox} role="status">Không tìm thấy mã đơn phù hợp.</p>}
  </section>;
}
