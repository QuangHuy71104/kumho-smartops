"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { IScannerControls } from "@zxing/browser";
import { BOARDING_LEAD_MINUTES, parseBoardingCode, type BoardingScan } from "../../../lib/boarding-pass";
import { OPERATING_TIME_ZONE } from "../../_lib/operating-time";
import { formatTravelDate } from "../_lib/ticket-data";
import styles from "../Tickets.module.css";

const messages: Record<BoardingScan["result"], string> = {
  ready: "Vé hợp lệ. Đối chiếu ghế và chuyến rồi xác nhận khách lên xe.",
  early: `Chưa đến giờ lên xe. Có thể xác nhận trong ${BOARDING_LEAD_MINUTES} phút trước giờ khởi hành.`,
  closed: "Chuyến đã đóng xác nhận lên xe.",
  activated: "Đã kích hoạt vé và xác nhận khách lên xe.",
  used: "Mã này đã được xác nhận lên xe trước đó.",
};
const boardingTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: OPERATING_TIME_ZONE });

export default function TicketScanner() {
  const video = useRef<HTMLVideoElement>(null);
  const camera = useRef<IScannerControls | null>(null);
  const cameraRun = useRef(0);
  const working = useRef(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState<BoardingScan | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      cameraRun.current += 1;
      camera.current?.stop();
    };
  }, []);

  function stopCamera() {
    cameraRun.current += 1;
    camera.current?.stop();
    camera.current = null;
    setCameraActive(false);
  }

  async function verify(value: string, action: "inspect" | "activate") {
    if (working.current) return;
    setError("");
    setTicket(null);
    if (!parseBoardingCode(value)) {
      setError("Mã QR không phải vé lên xe KumhoGo.");
      return;
    }
    working.current = true;
    setBusy(true);
    try {
      const response = await fetch(bookingPath("/api/manager/boarding"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: value.trim(), action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail ?? "Không thể kiểm tra vé lúc này.");
      setTicket(data.ticket);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể kiểm tra vé lúc này.");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    const element = video.current;
    if (!element || cameraActive || busy) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera không khả dụng. Bạn có thể quét từ ảnh vé.");
      return;
    }
    setError("");
    setTicket(null);
    setCameraActive(true);
    const run = ++cameraRun.current;
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (run !== cameraRun.current) return;
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, element, (result, _failure, active) => {
        if (!result || run !== cameraRun.current) return;
        active.stop();
        stopCamera();
        const value = result.getText();
        setCode(value);
        void verify(value, "inspect");
      });
      if (run === cameraRun.current) camera.current = controls;
      else controls.stop();
    } catch {
      if (run !== cameraRun.current) return;
      stopCamera();
      setError("Không mở được camera. Hãy kiểm tra quyền camera hoặc quét từ ảnh vé.");
    }
  }

  async function readPhoto(file: File) {
    if (busy) return;
    stopCamera();
    setError("");
    setTicket(null);
    const url = URL.createObjectURL(file);
    setBusy(true);
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const result = await new BrowserQRCodeReader().decodeFromImageUrl(url);
      const value = result.getText();
      setCode(value);
      await verify(value, "inspect");
    } catch {
      setError("Không đọc được mã QR trong ảnh. Hãy thử ảnh vé rõ nét.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }

  function manualCheck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopCamera();
    void verify(code, "inspect");
  }

  return <div className={styles.scanPanel}>
    <div className={styles.scanActions}>
      {cameraActive ? <button type="button" onClick={stopCamera}>Tắt camera</button>
        : <button type="button" disabled={busy} onClick={() => void startCamera()}>Mở camera</button>}
      <label className={styles.scanFile}>Quét từ ảnh vé
        <input type="file" accept="image/*" disabled={busy} onChange={(event) => {
          const [file] = event.currentTarget.files ?? [];
          if (file) void readPhoto(file);
          event.currentTarget.value = "";
        }} />
      </label>
    </div>
    <video className={styles.scanVideo} ref={video} autoPlay muted playsInline hidden={!cameraActive} aria-label="Khung quét mã QR" />
    <form className={styles.scanForm} onSubmit={manualCheck}>
      <label>Mã QR đã đọc<input value={code} onChange={(event) => { setCode(event.target.value); setTicket(null); setError(""); }} type="text" autoComplete="off" maxLength={100} required /></label>
      <button type="submit" disabled={busy}>{busy ? "Đang kiểm tra…" : "Kiểm tra vé"}</button>
    </form>
    {error ? <p className={styles.scanError} role="alert">{error}</p> : null}
    {ticket ? <section className={styles.scanResult} aria-labelledby="scanned-seat" data-result={ticket.result}>
      <h2 id="scanned-seat">Ghế {ticket.seat}</h2>
      <p role="status">{messages[ticket.result]}</p>
      <dl className={styles.bookingDetailGrid}>
        <div><dt>Mã vé</dt><dd>{ticket.bookingId}</dd></div>
        <div><dt>Khởi hành</dt><dd>{ticket.departure} · {formatTravelDate(ticket.date)}</dd></div>
        <div><dt>Tuyến xe</dt><dd>{ticket.routeLabel}</dd></div>
        <div><dt>Điểm đón</dt><dd>{ticket.pickupPoint}</dd></div>
        {ticket.checkedInAt ? <div><dt>Thời điểm xác nhận</dt><dd>{boardingTime.format(new Date(ticket.checkedInAt))}</dd></div> : null}
      </dl>
      {ticket.canCheckIn ? <button type="button" disabled={busy} onClick={() => void verify(code, "activate")}>Xác nhận lên xe</button> : null}
    </section> : null}
  </div>;
}
