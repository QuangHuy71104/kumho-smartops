"use client";

import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import type { CustomerOrder } from "../../../lib/customer-orders";
import OrderCard from "./OrderCard";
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
  const matchingOrders = orders?.filter((order) => (
    (!status || order.payment_status === status) && order.items.some((item) =>
      (!date || item.date === date) && (!route || t(item.routeLabel).toLowerCase().includes(route.toLowerCase().trim()))
    )
  ));
  const visibleOrders = recent ? orders?.slice(0, 3) : matchingOrders;
  const hasFilters = search.code || status || date || route;

  return <section className={page.history} aria-labelledby="history-heading">
    <div className={`${page.panel} ${page.historyHeading}`}>
      <h2 id="history-heading">{t(recent ? "Đơn gần đây" : "Đơn vé của bạn")}</h2>
      {recent ? <Link href="/lich-su-mua-ve" className={page.textLink}>{t("Lịch sử mua vé") + " →"}</Link> : <form className={page.historyFilters} onSubmit={submit}>
        <label><span>{t("Mã đơn")}</span><input type="search" value={query} maxLength={48} pattern={String.raw`\s*[A-Za-z0-9\-]*\s*`} onChange={(event) => setQuery(event.target.value)} placeholder={t("Nhập mã đơn")} autoComplete="off" /></label>
        <label><span>{t("Ngày đi")}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label><span>{t("Tuyến đường")}</span><input type="search" value={route} onChange={(event) => setRoute(event.target.value)} /></label>
        <label><span>{t("Trạng thái thanh toán")}</span><select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t("Tất cả")}</option>
          {["Chưa thanh toán", "Thanh toán một phần", "Đã thanh toán"].map((option) => <option key={option} value={option}>{t(option)}</option>)}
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
    </div> : orders === null ? <p className={page.stateBox} role="status">{t("Đang tải vé…")}</p> : visibleOrders?.length ? <ul className={page.orderList}>
      {visibleOrders.map((order) => <li key={order.id}><OrderCard order={order} t={t} account /></li>)}
    </ul> : hasFilters ? <p className={page.stateBox} role="status">{t("Không tìm thấy đơn phù hợp trong tài khoản này.")}</p> : <div className={page.panel}>
      <p role="status">{t("Bạn chưa có đơn đặt vé.")}</p><Link className={styles.primary} href="/dat-ve">{t("Tìm chuyến xe")}</Link>
    </div>}
  </section>;
}
