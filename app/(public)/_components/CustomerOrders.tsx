"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import styles from "../public.module.css";

type CustomerOrder = {
  id: string;
  status: string;
  items: { tripId: string; routeLabel: string; date: string; departure: string; seats: string[]; status: string | null }[];
};

export default function CustomerOrders() {
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/customer/orders", { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result: { orders: CustomerOrder[] } = await response.json();
      setOrders(result.orders);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  if (error) return <section className={styles.contentPanel}>
    <p role="alert">Không thể tải lịch sử vé.</p>
    <button className={styles.secondary} type="button" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Thử lại</button>
  </section>;
  if (orders === null) return <p role="status">Đang tải vé…</p>;
  if (!orders.length) return <section className={styles.contentPanel}><h2>Bạn chưa có đơn đặt vé</h2><Link className={styles.primary} href="/dat-ve">Tìm chuyến xe</Link></section>;

  return <ul className={styles.orderList}>{orders.map((order) => <li className={styles.contentPanel} key={order.id}>
    <div className={styles.orderHeading}><h2>{order.id}</h2><span>{order.status}</span></div>
    <ul className={styles.orderItems}>{order.items.map((item) => <li key={item.tripId}>
      <strong>{item.routeLabel}</strong>
      <p>{formatTravelDate(item.date)} · {item.departure.slice(0, 5)} · Ghế {item.seats.join(", ")}{item.status === "Đã hủy" ? " · Đã hủy" : ""}</p>
    </li>)}</ul>
  </li>)}</ul>;
}
