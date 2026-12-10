"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { useState, type FormEvent } from "react";
import layout from "../public.module.css";
import styles from "./Survey.module.css";

const choices = ["Rất không hài lòng", "Không hài lòng", "Bình thường", "Hài lòng", "Rất hài lòng"];

export default function CustomerFeedbackForm({ token }: { token: string }) {
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rating = Number(new FormData(event.currentTarget).get("rating"));
    setPending(true);
    setError("");
    try {
      const response = await fetch(bookingPath("/api/customer/feedback"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, rating }),
      });
      if (response.ok) setSubmitted(true);
      else setError((await response.json()).detail ?? "Chưa gửi được phản hồi. Vui lòng thử lại.");
    } catch {
      setError("Chưa gửi được phản hồi. Vui lòng kiểm tra kết nối.");
    } finally {
      setPending(false);
    }
  }

  if (submitted) return <p role="status">Phản hồi đã được ghi nhận. Cảm ơn bạn!</p>;
  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.ratings} disabled={pending}>
        <legend>Bạn hài lòng thế nào với dịch vụ vừa sử dụng?</legend>
        {choices.map((label, index) => (
          <label key={label}><input type="radio" name="rating" value={index + 1} required /><span><strong>{index + 1}</strong>{label}</span></label>
        ))}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button className={layout.primary} type="submit" disabled={pending}>{pending ? "Đang gửi…" : "Gửi phản hồi"}</button>
    </form>
  );
}
