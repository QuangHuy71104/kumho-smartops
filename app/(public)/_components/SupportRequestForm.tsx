"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import { useState, type FormEvent } from "react";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export default function SupportRequestForm({ invoice = false }: { invoice?: boolean }) {
  const t = translator(usePublicLanguage());
  const [feedback, setFeedback] = useState<{ text: string; success: boolean; id?: number } | null>(null);
  const [sending, setSending] = useState(false);

  async function submitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const message = fields.get("message");
    const payload = invoice
      ? { orderId: fields.get("orderId"), invoiceAction: fields.get("invoiceAction"), message }
      : { subject: fields.get("subject"), message };
    setSending(true);
    setFeedback(null);
    try {
      const response = await fetch(bookingPath("/api/customer/support"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Không thể gửi yêu cầu.");
      form.reset();
      setFeedback({ text: "Đã gửi yêu cầu #{id}.", id: result.id, success: true });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "Không thể gửi yêu cầu.", success: false });
    } finally {
      setSending(false);
    }
  }

  return <form className={page.form} aria-busy={sending} onSubmit={submitSupport}>
    {invoice ? <>
      <label>{t("Mã đơn vé")}<input name="orderId" required maxLength={24} autoCapitalize="characters" spellCheck={false} placeholder="KGO-…" /></label>
      <label>{t("Loại yêu cầu")}<select name="invoiceAction" defaultValue="issue">
        <option value="issue">{t("Yêu cầu xuất hóa đơn")}</option>
        <option value="retrieve">{t("Yêu cầu nhận lại hóa đơn")}</option>
      </select></label>
      <label>{t("Ghi chú (không bắt buộc)")}<textarea name="message" maxLength={2000} rows={3} /></label>
    </> : <>
      <label>{t("Chủ đề")}<input name="subject" required minLength={3} maxLength={120} placeholder={t("Ví dụ: Hỏi về trạng thái đơn vé")} /></label>
      <label>{t("Nội dung")}<textarea name="message" required minLength={10} maxLength={2000} rows={4} placeholder={t("Ghi mã đơn và nội dung cần hỗ trợ")} /></label>
    </>}
    <button className={styles.primary} type="submit" disabled={sending}>{sending ? t("Đang gửi…") : t("Gửi yêu cầu")}</button>
    {feedback ? <p className={page.feedback} data-success={feedback.success} role={feedback.success ? "status" : "alert"}>{t(feedback.text, feedback.id === undefined ? undefined : { id: feedback.id })}</p> : null}
  </form>;
}
