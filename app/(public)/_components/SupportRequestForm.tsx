"use client";

import { useState, type FormEvent } from "react";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export default function SupportRequestForm() {
  const [feedback, setFeedback] = useState<{ text: string; success: boolean } | null>(null);
  const [sending, setSending] = useState(false);

  async function submitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSending(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/customer/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subject: fields.get("subject"), message: fields.get("message") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Không thể gửi yêu cầu.");
      form.reset();
      setFeedback({ text: `Đã gửi yêu cầu #${result.id}.`, success: true });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "Không thể gửi yêu cầu.", success: false });
    } finally {
      setSending(false);
    }
  }

  return <form className={page.form} aria-busy={sending} onSubmit={submitSupport}>
    <label>Chủ đề<input name="subject" required minLength={3} maxLength={120} placeholder="Ví dụ: Hỏi về trạng thái đơn vé" /></label>
    <label>Nội dung<textarea name="message" required minLength={10} maxLength={2000} rows={4} placeholder="Ghi mã đơn và nội dung cần hỗ trợ" /></label>
    <button className={styles.primary} type="submit" disabled={sending}>{sending ? "Đang gửi…" : "Gửi yêu cầu"}</button>
    {feedback ? <p className={page.feedback} data-success={feedback.success} role={feedback.success ? "status" : "alert"}>{feedback.text}</p> : null}
  </form>;
}
