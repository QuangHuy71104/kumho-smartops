"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { boardingCode, type BoardingPass } from "../../../lib/boarding-pass";
import { OPERATING_TIME_ZONE } from "../../_lib/operating-time";
import { formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

function savePng(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ticketPng(qr: HTMLCanvasElement, lines: { title: string; route: string; departure: string; seat: string; code: string }) {
  const image = document.createElement("canvas");
  image.width = 560;
  image.height = 650;
  const ctx = image.getContext("2d");
  if (!ctx) throw new Error();
  ctx.fillStyle = "#fffaf5";
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.fillStyle = "#351c31";
  ctx.fillRect(0, 0, image.width, 84);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 33px sans-serif";
  ctx.fillText("KumhoGo", 30, 54);
  ctx.font = "20px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(lines.title, 530, 54);
  ctx.textAlign = "left";
  ctx.fillStyle = "#291b27";
  ctx.font = "bold 23px sans-serif";
  let line = "";
  let y = 119;
  for (const word of lines.route.split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > 500 && line) {
      ctx.fillText(line, 30, y, 500);
      line = word;
      y += 27;
    } else line = candidate;
    if (y >= 200) break;
  }
  ctx.fillText(line, 30, y, 500);
  ctx.font = "20px sans-serif";
  ctx.fillText(lines.departure, 30, y + 34, 500);
  ctx.fillText(lines.seat, 30, y + 64, 500);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, Math.floor((image.width - qr.width) / 2), 284);
  ctx.textAlign = "center";
  ctx.fillText(lines.code, 280, 622, 510);
  return new Promise<Blob>((resolve, reject) => image.toBlob((blob) => blob ? resolve(blob) : reject(new Error()), "image/png"));
}

function BoardingSeat({ pass }: { pass: BoardingPass }) {
  const router = useRouter();
  const language = usePublicLanguage();
  const t = translator(language);
  const qr = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const canvas = qr.current;
    if (!canvas || pass.checkedInAt) return;
    let mounted = true;
    void import("qrcode").then(({ toCanvas }) => toCanvas(canvas, boardingCode(pass.token), {
      scale: 8, margin: 4, errorCorrectionLevel: "M",
    })).then(() => { if (mounted) setReady(true); })
      .catch(() => { if (mounted) setNotice("Không thể hiển thị mã QR vé."); });
    return () => { mounted = false; };
  }, [pass.token, pass.checkedInAt]);

  async function exportTicket(share: boolean) {
    const canvas = qr.current;
    if (!canvas || busy || !ready) return;
    setBusy(true);
    setNotice("");
    try {
      const png = await ticketPng(canvas, {
        title: t("Vé lên xe"),
        route: t(pass.routeLabel),
        departure: `${pass.departure} · ${formatTravelDate(pass.date)}`,
        seat: `${t("Ghế")} ${pass.seat}`,
        code: pass.bookingId,
      });
      const file = new File([png], `KumhoGo-${pass.bookingId}-${pass.seat}.png`, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: t("Vé lên xe"), files: [file] });
      } else if (share && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
          setNotice("Đã sao chép ảnh vé. Bạn có thể dán vào cuộc trò chuyện.");
        } catch {
          savePng(file);
          setNotice("Đã tải ảnh vé để bạn gửi cho người đi cùng.");
        }
      } else {
        savePng(file);
        if (share) setNotice("Đã tải ảnh vé để bạn gửi cho người đi cùng.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice("Không thể lưu hoặc chia sẻ vé lúc này.");
    } finally {
      setBusy(false);
    }
  }

  const checkedAt = pass.checkedInAt ? new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-GB", {
    dateStyle: "short", timeStyle: "short", timeZone: OPERATING_TIME_ZONE,
  }).format(new Date(pass.checkedInAt)) : null;

  return <div className={page.boardingSeat}>
    {checkedAt ? <p className={page.boardingChecked}><strong>{t("Đã xác nhận lên xe")}</strong> · {checkedAt}</p> : <>
      <canvas ref={qr} width={230} height={230} role="img" aria-label={t("Mã QR lên xe ghế {seat}", { seat: pass.seat })} />
      <p>{t("Đưa mã QR của từng ghế cho nhà xe quét. Mỗi mã chỉ dùng một lần.")}</p>
    </>}
    <div className={page.filterActions}>
      {!checkedAt ? <>
        <button className={styles.primary} type="button" disabled={busy || !ready} onClick={() => void exportTicket(false)}>{t("Tải vé PNG")}</button>
        <button className={styles.secondary} type="button" disabled={busy || !ready} onClick={() => void exportTicket(true)}>{t("Chia sẻ vé")}</button>
      </> : null}
      <button className={styles.secondary} type="button" onClick={() => router.refresh()}>{t("Cập nhật vé")}</button>
    </div>
    {notice ? <p role="status">{t(notice)}</p> : null}
  </div>;
}

export default function BoardingPasses({ passes }: { passes: BoardingPass[] }) {
  const t = translator(usePublicLanguage());
  const [token, setToken] = useState(passes[0]?.token);
  const pass = passes.find((item) => item.token === token) ?? passes[0];
  if (!pass) return null;
  return <section className={page.boardingPass}>
    <div className={page.boardingPassHeading}>
      <h3>{t("Vé lên xe")}</h3>
      {passes.length > 1 ? <label>{t("Chọn ghế để hiện QR")}
        <select value={pass.token} onChange={(event) => setToken(event.target.value)}>
          {passes.map((seat) => <option key={seat.token} value={seat.token}>{t("Ghế")} {seat.seat}{seat.checkedInAt ? ` · ${t("Đã xác nhận lên xe")}` : ""}</option>)}
        </select>
      </label> : <strong>{t("Ghế")} {pass.seat}</strong>}
    </div>
    <BoardingSeat key={pass.token} pass={pass} />
  </section>;
}
