"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { AppUser } from "../../lib/supabase/server.ts";
import { formatTravelDate } from "../ve-xe/_lib/ticket-data";
import styles from "./customer-booking.module.css";

type CustomerOrder = {
  id: string;
  status: string;
  items: { tripId: string; routeLabel: string; date: string; departure: string; seats: string[]; status: string | null }[];
};

export default function CustomerAccount({ user, orderVersion, available }: {
  user: AppUser | null; orderVersion: number; available: boolean;
}) {
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [orderError, setOrderError] = useState(false);
  const [supportMessage, setSupportMessage] = useState("");
  const [sending, setSending] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void fetch("/api/customer/orders", { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result: { orders: CustomerOrder[] } = await response.json();
      setOrders(result.orders);
      setOrderError(false);
    }).catch(() => { if (!controller.signal.aborted) setOrderError(true); });
    return () => controller.abort();
  }, [userId, orderVersion]);

  async function submitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSending(true);
    setSupportMessage("");
    try {
      const response = await fetch("/api/customer/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subject: fields.get("subject"), message: fields.get("message") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Không thể gửi yêu cầu.");
      form.reset();
      setSupportMessage(`Đã gửi yêu cầu #${result.id}.`);
    } catch (error) {
      setSupportMessage(error instanceof Error ? error.message : "Không thể gửi yêu cầu.");
    } finally {
      setSending(false);
    }
  }

  return <>
    {user ? <section className={styles.publicSection} id="ve-cua-toi">
      <h2>Vé của tôi</h2>
      {orderError ? <p role="alert">Không thể tải lịch sử vé.</p> : orders === null ? <p role="status">Đang tải vé…</p> : orders.length ? (
        <ul className={styles.orderList}>{orders.map((order) => <li key={order.id}>
          <strong>{order.id}</strong> · {order.status}
          {order.items.map((item) => <p key={item.tripId}>{item.routeLabel} · {formatTravelDate(item.date)} · {item.departure.slice(0, 5)} · Ghế {item.seats.join(", ")}{item.status === "Đã hủy" ? " · Đã hủy" : ""}</p>)}
        </li>)}</ul>
      ) : <p>Bạn chưa có đơn đặt vé.</p>}
    </section> : null}
    <section className={styles.publicSection} id="ho-tro">
      <h2>Hỗ trợ khách hàng</h2>
      <p>Tổng đài đặt vé <a href="tel:19006065">1900 6065</a>. Nếu đã đặt vé, hãy kèm mã đơn khi gửi yêu cầu.</p>
      {available && user ? <form className={`${styles.checkout} ${styles.supportForm}`} onSubmit={submitSupport}>
        <label>Chủ đề<input name="subject" required minLength={3} maxLength={120} /></label>
        <label>Nội dung<textarea name="message" required minLength={10} maxLength={2000} rows={4} /></label>
        <button className={styles.checkoutButton} type="submit" disabled={sending}>{sending ? "Đang gửi…" : "Gửi yêu cầu"}</button>
      </form> : available ? <a href="/auth/customer/google?next=%2F%23ho-tro">Đăng nhập Google để gửi yêu cầu</a> : null}
      {supportMessage ? <p role="status">{supportMessage}</p> : null}
    </section>
  </>;
}
