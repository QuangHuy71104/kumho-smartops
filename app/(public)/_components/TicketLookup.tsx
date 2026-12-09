"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { PHONE_PATTERN } from "../../../lib/passenger-contact";

import { useState, type FormEvent } from "react";
import type { CustomerOrder } from "../../../lib/customer-orders";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import OrderCard from "./OrderCard";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export default function TicketLookup() {
  const t = translator(usePublicLanguage());
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setOrder(null);
    setError("");
    setPending(true);
    try {
      const response = await fetch(bookingPath("/api/customer/ticket-lookup"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: fields.get("code"), phone: fields.get("phone") }),
      });
      const result = await response.json();
      if (response.ok && result.order) setOrder(result.order);
      else setError(response.status < 500 && result.detail ? result.detail : "Không thể tra cứu vé lúc này.");
    } catch {
      setError("Không thể tra cứu vé lúc này.");
    } finally {
      setPending(false);
    }
  }

  return <section className={page.history} aria-labelledby="lookup-heading">
    <div className={page.panel}>
      <h2 id="lookup-heading">{t("Thông tin đặt vé")}</h2>
      <p>{t("Nhập số điện thoại đã dùng khi đặt vé và mã đơn KumhoGo.")}</p>
      <form className={page.lookupForm} onSubmit={lookup} aria-busy={pending} onChange={() => { setOrder(null); setError(""); }}>
        <fieldset disabled={pending}>
          <label><span>{t("Số điện thoại")}</span><input name="phone" type="tel" autoComplete="tel" placeholder="09…" maxLength={32} pattern={PHONE_PATTERN} required /></label>
          <label><span>{t("Mã vé")}</span><input name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="KGO-…" maxLength={32} pattern="[Kk][Gg][Oo]-[0-9]{6}-[0-9A-Fa-f]{10}" required /></label>
          <button className={styles.primary} type="submit">{pending ? t("Đang tra cứu…") : t("Tra cứu vé")}</button>
        </fieldset>
      </form>
      {error ? <p className={page.stateBox} role="alert">{t(error)}</p> : null}
    </div>
    {order ? <div aria-live="polite"><OrderCard order={order} t={t} /></div> : null}
  </section>;
}
