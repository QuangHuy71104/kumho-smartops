"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PHONE_PATTERN, validPassengerPhone } from "../../../lib/passenger-contact";
import styles from "../Customers.module.css";

export default function ChangeCustomerPhone({ id }: { id: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!validPassengerPhone(phone)) {
      setFeedback({ ok: false, text: "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số." });
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch(bookingPath(`/api/manager/customers/${id}/phone`), {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }),
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.detail ?? "Chưa đổi được số điện thoại.");
      }
      setPhone("");
      setFeedback({ ok: true, text: "Đã cập nhật số hiện tại. Số trước đây vẫn tra cứu được trên hồ sơ này." });
      router.refresh();
    } catch (error) {
      setFeedback({ ok: false, text: error instanceof Error ? error.message : "Chưa đổi được số điện thoại." });
    } finally {
      setBusy(false);
    }
  }

  return <details id="thay-doi-so-dien-thoai" className={styles.phoneChange}>
    <summary className={styles.secondary}>Thay đổi số điện thoại</summary>
    <form className={styles.formGrid} onSubmit={submit} aria-busy={busy}>
      <label>Số điện thoại mới<input type="tel" required autoComplete="off" pattern={PHONE_PATTERN} maxLength={32}
        value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <p className={styles.muted}>Chỉ đổi số sau khi đã xác nhận với khách. Vé, giao dịch và số đã dùng vẫn nằm trong hồ sơ này.</p>
      <div className={styles.actions}><button className={styles.primary} type="submit" disabled={busy}>{busy ? "Đang cập nhật…" : "Lưu số mới"}</button></div>
      {feedback && <p role={feedback.ok ? "status" : "alert"} className={feedback.ok ? styles.muted : styles.error}>{feedback.text}</p>}
    </form>
  </details>;
}
