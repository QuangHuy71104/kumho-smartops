"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { useState } from "react";
import { SURVEY_DAYS } from "../_lib/customer-insights";
import styles from "../Customers.module.css";

export default function CustomerSurveyInvite({ id, transaction }: { id: string; transaction: string }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function invite() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(bookingPath(`/api/manager/customers/${id}/feedback`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transaction }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.detail ?? "Chưa tạo được liên kết khảo sát.");
        return;
      }
      setUrl(new URL(bookingPath(result.path), window.location.origin).href);
    } catch {
      setError("Chưa tạo được liên kết. Vui lòng kiểm tra kết nối.");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Đã sao chép liên kết.");
    } catch {
      setMessage("Chọn đường dẫn bên trên để sao chép.");
    }
  }

  return (
    <div className={styles.surveyInvite}>
      {url ? <><input aria-label="Liên kết khảo sát" readOnly value={url} onFocus={(event) => event.target.select()} /><button type="button" className={styles.secondary} onClick={copy}>Sao chép</button><small>Gửi khách hàng. Liên kết dùng một lần, có hiệu lực {SURVEY_DAYS} ngày.</small><small role="status">{message}</small></>
        : <button type="button" className={styles.secondary} onClick={invite} disabled={pending}>{pending ? "Đang tạo…" : "Tạo liên kết khảo sát"}</button>}
      {error && <small className={styles.error} role="alert">{error}</small>}
    </div>
  );
}
