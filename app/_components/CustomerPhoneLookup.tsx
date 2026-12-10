"use client";

import { useEffect, useRef, useState } from "react";
import { bookingPath } from "../../lib/booking-demo-path";
import { normalizeBookingPhone } from "../../lib/customer-orders";
import type { CustomerContact } from "../../lib/customer-identity";
import { PHONE_PATTERN, validPassengerPhone } from "../../lib/passenger-contact";
import styles from "./CustomerPhoneLookup.module.css";

type LookupContact = Omit<CustomerContact, "id" | "source"> & Partial<Pick<CustomerContact, "id" | "source">>;
const identity = (value: string) => value;

export default function CustomerPhoneLookup({ value, onChange, onContact, scope, name, t = identity }: {
  value: string;
  onChange: (value: string) => void;
  onContact: (contact: LookupContact | null) => void;
  scope: "manager" | "customer";
  name?: string;
  t?: (value: string) => string;
}) {
  const request = useRef<{ phone: string; controller: AbortController } | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { request.current?.controller.abort(); }, []);

  async function lookup(explicit = false) {
    if (!validPassengerPhone(value)) {
      if (explicit) setStatus("Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.");
      return;
    }
    const phone = normalizeBookingPhone(value);
    if (!explicit && request.current?.phone === phone) return;
    request.current?.controller.abort();
    const controller = new AbortController();
    request.current = { phone, controller };
    setBusy(true);
    setStatus("");
    const path = scope === "manager" ? "/api/manager/customers/phone-lookup" : bookingPath("/api/customer/profile/phone-lookup");
    try {
      const response = await fetch(path, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone }), signal: controller.signal,
      });
      if (!response.ok) throw new Error("Lookup unavailable");
      const { contact }: { contact: LookupContact | null } = await response.json();
      if (controller.signal.aborted) return;
      onContact(contact);
      setStatus(contact ? "Đã tìm thấy hồ sơ."
        : scope === "manager" ? "Chưa có hồ sơ cho số này. Nhập thông tin để tạo mới."
          : "Số này chưa có trong hồ sơ của bạn. Bạn có thể nhập thông tin người đặt.");
    } catch {
      if (!controller.signal.aborted) setStatus("Chưa tra cứu được hồ sơ. Vui lòng thử lại.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <div className={styles.lookup}>
    <label>{t("Số điện thoại")}
      <input type="tel" name={name} autoComplete="tel" pattern={PHONE_PATTERN} maxLength={32} required
        value={value} onChange={(event) => {
          request.current?.controller.abort();
          request.current = null;
          setBusy(false);
          setStatus("");
          onChange(event.target.value);
          onContact(null);
        }} onBlur={() => void lookup()} />
    </label>
    <button className={styles.button} type="button" disabled={busy} onClick={() => void lookup(true)}>
      {t(busy ? "Đang tìm hồ sơ…" : "Tra cứu theo số điện thoại")}
    </button>
    {status && <small role="status">{t(status)}</small>}
  </div>;
}
