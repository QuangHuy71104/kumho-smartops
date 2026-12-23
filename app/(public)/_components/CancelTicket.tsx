"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export default function CancelTicket({ bookingId, paid, seatCount, viaVNPaySession, sandbox }: { viaVNPaySession?: boolean; sandbox?: boolean; bookingId: string; paid: boolean; seatCount: number }) {
  const router = useRouter();
  const t = translator(usePublicLanguage());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(bookingPath("/api/customer/tickets/cancel"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookingId, viaVNPaySession }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(response.status < 500 && result?.detail ? result.detail : "Không thể hủy vé lúc này.");
      }
      setSaved(true);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể hủy vé lúc này.");
    } finally {
      setBusy(false);
    }
  }

  if (saved) return <p className={page.stateBox} role="status">{t(paid ? "Đã hủy vé và gửi yêu cầu hoàn tiền." : "Đã hủy vé.")}</p>;
  if (!confirming) return <button className={page.cancelButton} type="button" onClick={() => setConfirming(true)}>{t("Hủy vé")}</button>;
  return <div className={page.cancelPanel}>
    <p>{t("Xác nhận hủy {count} chỗ trên chuyến này?", { count: seatCount })}</p>
    <p>{t(paid && sandbox ? "VNPay Sandbox chỉ ghi nhận trạng thái hoàn tiền, không chuyển tiền thật." : paid ? "Chỗ sẽ được mở bán lại. Nhân viên sẽ kiểm tra và xử lý yêu cầu hoàn tiền." : "Chỗ đã chọn sẽ được mở bán lại ngay.")}</p>
    <div className={page.filterActions}>
      <button className={page.cancelButton} type="button" disabled={busy} onClick={() => void cancel()}>{t(busy ? "Đang hủy vé…" : "Xác nhận hủy")}</button>
      <button className={styles.secondary} type="button" disabled={busy} onClick={() => { setConfirming(false); setError(""); }}>{t("Giữ vé")}</button>
    </div>
    {error ? <p role="alert">{t(error)}</p> : null}
  </div>;
}
