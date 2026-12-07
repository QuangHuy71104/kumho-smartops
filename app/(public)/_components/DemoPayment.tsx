"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { bookingPath } from "../../../lib/booking-demo-path";
import { DEMO_PAYMENT_CODE, DEMO_PAYMENT_MINUTES, type DemoPayment as DemoPaymentRecord } from "../../../lib/demo-payments";
import { formatDemoPrice } from "../../ve-xe/_lib/ticket-data";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

type DemoCommand =
  | { action: "start"; orderId: string }
  | { action: "inspect"; code: string }
  | { action: "finish"; code: string; outcome: "paid" | "failed" };

async function requestDemoPayment(command: DemoCommand, signal?: AbortSignal): Promise<DemoPaymentRecord> {
  const result = await fetch(bookingPath("/api/customer/demo-payment"), {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(command), signal,
  });
  const body = await result.json().catch(() => null);
  if (!result.ok || !body?.payment) throw new Error(result.status < 500 && body?.detail ? body.detail : "Không thể mở phiên thanh toán thử.");
  return body.payment;
}

const statusMessages: Record<DemoPaymentRecord["status"], string> = {
  pending: "Chờ kết quả thanh toán thử.",
  failed: "Thanh toán thử thất bại. Bạn có thể tạo mã mới trên thiết bị đặt vé.",
  paid: "Thanh toán thử thành công.",
  expired: "Mã thanh toán thử đã hết hạn.",
};

export function DemoPaymentQr({ orderId }: { orderId: string }) {
  const t = translator(usePublicLanguage());
  const router = useRouter();
  const [payment, setPayment] = useState<DemoPaymentRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const path = payment?.status === "pending" ? bookingPath(`/thanh-toan-thu#${payment.code}`) : null;

  useEffect(() => {
    if (!path || !canvas.current) return;
    const target = canvas.current;
    const url = new URL(path, window.location.origin).href;
    void import("qrcode").then(({ toCanvas }) => toCanvas(target, url, { scale: 6, margin: 4 }))
      .catch(() => setError("Không thể hiển thị mã QR thử."));
  }, [path]);

  const pendingCode = payment?.status === "pending" ? payment.code : null;
  useEffect(() => {
    if (!pendingCode) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      void requestDemoPayment({ action: "inspect", code: pendingCode }, controller.signal).then((current) => {
        if (current.status !== "pending" && !controller.signal.aborted) {
          setPayment(current);
          router.refresh();
        }
      }).catch(() => undefined);
    }, 3000);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [pendingCode, router]);

  async function start() {
    setBusy(true);
    setError("");
    try {
      setPayment(await requestDemoPayment({ action: "start", orderId }));
      router.refresh();
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể mở phiên thanh toán thử."); }
    finally { setBusy(false); }
  }

  return <div className={page.demoPayment}>
    <h3>{t("Chuyển khoản ngân hàng bằng QR")}</h3>
    <p>{t("Thanh toán thử. Không thu tiền thật.")}</p>
    {path && payment ? <>
      <canvas ref={canvas} width={270} height={270} role="img" aria-label={t("Mã QR thanh toán thử")} />
      <p><strong>{formatDemoPrice(Number(payment.amount))}</strong> · {t("Mã đơn")} <strong>{payment.orderId}</strong></p>
      <p>{t("Quét bằng camera điện thoại. Mã có hiệu lực {minutes} phút.", { minutes: DEMO_PAYMENT_MINUTES })}</p>
      <a className={styles.secondary} href={path} target="_blank" rel="noreferrer">{t("Mở trên thiết bị này")}</a>
    </> : <button type="button" disabled={busy} className={styles.primary} onClick={() => void start()}>{t("Mở mã QR thanh toán thử")}</button>}
    {payment ? <p role="status">{t(statusMessages[payment.status])}</p> : null}
    {error ? <p role="alert">{t(error)}</p> : null}
  </div>;
}

export function DemoPaymentPhone() {
  const t = translator(usePublicLanguage());
  const [payment, setPayment] = useState<DemoPaymentRecord | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let currentRequest: AbortController | undefined;

    async function loadPayment() {
      currentRequest?.abort();
      const request = new AbortController();
      currentRequest = request;
      const code = window.location.hash.slice(1);
      try {
        const record = await (DEMO_PAYMENT_CODE.test(code)
          ? requestDemoPayment({ action: "inspect", code }, request.signal)
          : Promise.reject(new Error("Không tìm thấy phiên thanh toán thử.")));
        if (!request.signal.aborted) setPayment(record);
      } catch (failure) {
        if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : "Không thể mở phiên thanh toán thử.");
      } finally {
        if (!request.signal.aborted) setBusy(false);
      }
    }

    function handleHashChange() {
      setPayment(null);
      setError("");
      setBusy(true);
      void loadPayment();
    }

    window.addEventListener("hashchange", handleHashChange);
    void loadPayment();
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      currentRequest?.abort();
    };
  }, []);

  async function finish(outcome: "paid" | "failed") {
    if (!payment || busy) return;
    const { code } = payment;
    setBusy(true);
    setError("");
    try {
      const record = await requestDemoPayment({ action: "finish", code, outcome });
      if (window.location.hash === `#${code}`) setPayment(record);
    } catch (failure) {
      if (window.location.hash === `#${code}`) setError(failure instanceof Error ? failure.message : "Không thể mở phiên thanh toán thử.");
    } finally {
      if (window.location.hash === `#${code}`) setBusy(false);
    }
  }

  return <section className={page.panel} aria-labelledby="transfer-heading" aria-busy={busy}>
    <div className={page.transferHeader}>
      <h2 id="transfer-heading">{t(payment?.status === "paid" ? "Biên nhận chuyển khoản thử" : "Xác nhận chuyển khoản")}</h2>
      <p>{t("Thanh toán thử. Không thu tiền thật.")}</p>
    </div>
    {payment ? <>
      <dl className={page.transferDetails}>
        <div className={page.transferAmount}><dt>{t("Số tiền thử")}</dt><dd>{formatDemoPrice(Number(payment.amount))}</dd></div>
        <div><dt>{t("Tài khoản nhận")}</dt><dd>{t("Tài khoản mẫu KumhoGo")}</dd></div>
        <div><dt>{t("Nội dung chuyển khoản")}</dt><dd>{payment.orderId}</dd></div>
      </dl>
      <p className={page.transferStatus} data-paid={payment.status === "paid" || undefined} role="status">
        {t(statusMessages[payment.status])}
      </p>
      {payment.status === "pending" ? <>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void finish("paid")}>{t("Xác nhận chuyển khoản thử")}</button>
        <details className={page.transferOptions} key={payment.code}>
          <summary>{t("Tùy chọn kiểm thử")}</summary>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => void finish("failed")}>{t("Thử thất bại")}</button>
        </details>
      </> : <p>{t("Quay lại thiết bị đặt vé để xem trạng thái đơn.")}</p>}
    </> : busy ? <p role="status">{t("Đang tải…")}</p> : null}
    {error ? <p role="alert">{t(error)}</p> : null}
  </section>;
}
