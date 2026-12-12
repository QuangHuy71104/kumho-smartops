"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import Link from "next/link";
import { PHONE_PATTERN } from "../../../lib/passenger-contact";
import { SUPPORT_TRACKING_CODE, supportTopicIds, supportTopics, type SupportTopic } from "../../../lib/support-request";

import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import { useState, type FormEvent } from "react";
import styles from "../public.module.css";
import page from "../secondary.module.css";
import GoogleMark from "./GoogleMark";

export default function SupportRequestForm({ invoice = false, account, loginHref }: {
  invoice?: boolean; account?: { name: string; email: string; phone: string }; loginHref?: string;
}) {
  const t = translator(usePublicLanguage());
  const [feedback, setFeedback] = useState<{ text: string; success: boolean; id?: number; trackingCode?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [topic, setTopic] = useState<SupportTopic | "">("");

  async function submitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const message = fields.get("message");
    const mode = anonymous ? "anonymous" : account ? "account" : "guest";
    const payload = invoice
      ? { orderId: fields.get("orderId"), invoiceAction: fields.get("invoiceAction"), message }
      : { mode, topic, subject: fields.get("subject"), message, travelDate: fields.get("travelDate"),
        ...(anonymous ? {} : { orderReference: fields.get("orderReference") }),
        ...(mode === "guest" ? { name: fields.get("name"), phone: fields.get("phone"), email: fields.get("email") } : {}),
      };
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
      setTopic("");
      setFeedback({ text: "Đã gửi yêu cầu #{id}.", id: Number(result.id), success: true,
        trackingCode: typeof result.trackingCode === "string" && SUPPORT_TRACKING_CODE.test(result.trackingCode) ? result.trackingCode : undefined });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "Không thể gửi yêu cầu.", success: false });
    } finally {
      setSending(false);
    }
  }

  return <form className={page.form} aria-busy={sending} onSubmit={submitSupport}>
    <fieldset className={page.supportFields} disabled={sending}>
    {invoice ? <>
      <label>{t("Mã đơn vé")}<input name="orderId" required maxLength={24} pattern="KGO-[0-9]{6}-[0-9A-Fa-f]{10}" autoCapitalize="characters" spellCheck={false} placeholder="KGO-…" /></label>
      <label>{t("Loại yêu cầu")}<select name="invoiceAction" defaultValue="issue">
        <option value="issue">{t("Yêu cầu xuất hóa đơn")}</option>
        <option value="retrieve">{t("Yêu cầu nhận lại hóa đơn")}</option>
      </select></label>
      <label>{t("Ghi chú (không bắt buộc)")}<textarea name="message" maxLength={2000} rows={3} /></label>
    </> : <>
      <label>{t("Bạn cần hỗ trợ về việc gì?")}
        <select name="topic" required value={topic} onChange={(event) => setTopic(event.target.value as SupportTopic | "")}>
          <option value="" disabled>{t("Chọn loại hỗ trợ")}</option>
          {supportTopicIds.map((id) => <option key={id} value={id}>{t(supportTopics[id].label)}</option>)}
        </select>
      </label>
      <label>{t("Tiêu đề yêu cầu")}<input name="subject" required minLength={3} maxLength={120} placeholder={t("Ví dụ: Vé vẫn báo chờ thanh toán")} /></label>
      <div className={page.supportPair}>
        <label>{t("Ngày đi (không bắt buộc)")}<input type="date" name="travelDate" min="1900-01-01" max="9999-12-31" /></label>
        {!anonymous && <label>{t("Mã đơn vé (không bắt buộc)")}
          <input name="orderReference" pattern="KGO-[0-9]{6}-[0-9A-Fa-f]{10}" maxLength={24} autoCapitalize="characters" spellCheck={false} placeholder="KGO-…" />
        </label>}
      </div>
      <label>{t("Mô tả chi tiết")}
        <textarea name="message" required minLength={10} maxLength={2000} rows={5} aria-describedby="support-description-hint"
          placeholder={t(topic ? supportTopics[topic].prompt : supportTopics.other.prompt)} />
        <small id="support-description-hint">{t("Nêu điều đã xảy ra và cách bạn muốn nhân viên hỗ trợ. Không gửi mật khẩu, mã OTP hoặc số thẻ.")}</small>
      </label>
      <fieldset className={page.supportContact}>
        <legend>{t("Cách nhân viên liên hệ lại")}</legend>
        <label className={page.supportCheck}>
          <input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} />
          {t("Gửi ẩn danh")}
        </label>
        {anonymous ? <p>{t("Nhân viên vẫn đọc và xử lý yêu cầu. Hãy bỏ họ tên, số điện thoại, email và mã đơn khỏi nội dung để giữ ẩn danh.")}</p>
          : account ? <p>{t("Nhân viên sẽ dùng thông tin trong hồ sơ của bạn để liên hệ.")} <strong>{[account.name, account.phone, account.email].filter(Boolean).join(" · ")}</strong>
            {!account.phone && <> <Link href="/tai-khoan" className={page.textLink}>{t("Bổ sung số điện thoại")}</Link></>}
          </p> : <div className={page.supportFields}>
            <label>{t("Họ và tên")}<input name="name" autoComplete="name" minLength={2} maxLength={100} required /></label>
            <div className={page.supportPair}>
              <label>{t("Số điện thoại")}<input name="phone" type="tel" autoComplete="tel" pattern={PHONE_PATTERN} maxLength={32} required /></label>
              <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
            </div>
          </div>}
      </fieldset>
    </>}
    </fieldset>
    <button className={styles.primary} type="submit" disabled={sending}>{sending ? t("Đang gửi…") : t("Gửi yêu cầu")}</button>
    {feedback ? <p className={page.feedback} data-success={feedback.success} role={feedback.success ? "status" : "alert"}>{t(feedback.text, feedback.id === undefined ? undefined : { id: feedback.id })}</p> : null}
    {feedback?.trackingCode && <div>
      <p>{t("Lưu mã theo dõi này để xem phản hồi của nhân viên.")}</p>
      <p><code>{feedback.trackingCode}</code></p>
      <Link className={page.textLink} href={`/lien-he/theo-doi?ma=${feedback.trackingCode}`} referrerPolicy="no-referrer">{t("Theo dõi yêu cầu")}</Link>
    </div>}
    {!invoice && loginHref && <div className={page.supportSignIn}>
      <p>{t("Bạn muốn đăng nhập để khỏi nhập lại họ tên, số điện thoại và email?")}</p>
      <Link href={loginHref} className={styles.secondary}><GoogleMark /> {t("Đăng nhập bằng Google")}</Link>
    </div>}
  </form>;
}
