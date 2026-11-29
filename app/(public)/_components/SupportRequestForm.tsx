"use client";

import { useState, type FormEvent } from "react";
import styles from "../public.module.css";

export default function SupportRequestForm() {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function submitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSending(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subject: fields.get("subject"), message: fields.get("message") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Không thể gửi yêu cầu.");
      form.reset();
      setMessage(`Đã gửi yêu cầu #${result.id}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể gửi yêu cầu.");
    } finally {
      setSending(false);
    }
  }

  return <form className={styles.form} onSubmit={submitSupport}>
    <label>Chủ đề<input name="subject" required minLength={3} maxLength={120} /></label>
    <label>Nội dung<textarea name="message" required minLength={10} maxLength={2000} rows={4} /></label>
    <button className={styles.primary} type="submit" disabled={sending}>{sending ? "Đang gửi…" : "Gửi yêu cầu"}</button>
    {message ? <p role="status">{message}</p> : null}
  </form>;
}
