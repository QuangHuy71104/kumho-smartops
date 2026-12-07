"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

type PaymentIntent = "qr" | "cash" | "refresh" | "vnpay" | "vnpay-refresh";

export default function OrderPaymentActions({ orderId, qrEnabled, vnPayEnabled, vnPayPending, onlinePending, cash, expired }: {
  orderId: string;
  qrEnabled: boolean;
  vnPayEnabled: boolean;
  vnPayPending: boolean;
  onlinePending: boolean;
  cash: boolean;
  expired: boolean;
}) {
  const router = useRouter();
  const language = usePublicLanguage();
  const t = translator(language);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    if (!onlinePending) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [onlinePending, router]);

  async function act(intent: PaymentIntent) {
    setRunning(true);
    setFeedback(null);
    try {
      const response = await fetch(bookingPath("/api/customer/payments"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, intent, locale: language === "en" ? "en" : "vn" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(response.status < 500 && result.detail ? result.detail : "Không thể xử lý thanh toán lúc này.");
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      if (intent === "refresh" || intent === "vnpay-refresh") setFeedback({ text: "Đã yêu cầu kiểm tra giao dịch." });
      router.refresh();
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "Không thể xử lý thanh toán lúc này.", error: true });
    } finally {
      setRunning(false);
    }
  }

  return <>
    <div className={page.filterActions} aria-busy={running}>
      {onlinePending && qrEnabled ? <button type="button" className={styles.primary} disabled={running} onClick={() => void act("refresh")}>{t("Kiểm tra giao dịch")}</button> : null}
      {vnPayPending && vnPayEnabled ? <button type="button" className={styles.primary} disabled={running} onClick={() => void act("vnpay-refresh")}>{t("Kiểm tra giao dịch VNPay")}</button> : null}
      {!onlinePending && !expired ? <>
        {qrEnabled ? <button type="button" className={styles.primary} disabled={running} onClick={() => void act("qr")}>{t("Mở mã QR thanh toán")}</button> : null}
        {vnPayEnabled ? <button type="button" className={styles.primary} disabled={running} onClick={() => void act("vnpay")}>{t("Thanh toán qua VNPay Sandbox")}</button> : null}
        {!cash ? <button type="button" className={styles.secondary} disabled={running} onClick={() => void act("cash")}>{t("Chọn trả tiền mặt")}</button> : null}
      </> : null}
      <button type="button" className={styles.secondary} disabled={running} onClick={() => router.refresh()}>{t("Cập nhật trạng thái")}</button>
    </div>
    {feedback ? <p className={page.stateBox} role={feedback.error ? "alert" : "status"}>{t(feedback.text)}</p> : null}
  </>;
}
