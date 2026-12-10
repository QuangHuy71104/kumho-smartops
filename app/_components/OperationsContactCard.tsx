"use client";

import { useState, type FormEvent } from "react";
import { EMPTY_OPERATIONS_CONTACT, type OperationsContact } from "../../lib/operations-contact";
import { phoneLink } from "../../lib/passenger-contact";
import OperationsContactFields from "./OperationsContactFields";
import styles from "./PortalRecords.module.css";

export default function OperationsContactCard({ contact, onSave }: {
  contact?: OperationsContact | null; onSave?: (contact: OperationsContact) => Promise<void>;
}) {
  const [draft, setDraft] = useState<OperationsContact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !onSave || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
      setDraft(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Chưa lưu được thông tin liên hệ.");
    } finally {
      setBusy(false);
    }
  }
  return <section className={styles.detail} aria-label="Thông tin liên hệ">
    <h3>Thông tin liên hệ</h3>
    {contact ? <dl className={styles.fields}>
      <div><dt>Người liên hệ</dt><dd>{contact.name}</dd></div>
      <div><dt>Số điện thoại</dt><dd><a href={phoneLink(contact.phone)}>{contact.phone}</a></dd></div>
      {contact.email && <div><dt>Email</dt><dd><a href={"mailto:" + encodeURIComponent(contact.email).replace("%40", "@")}>{contact.email}</a></dd></div>}
    </dl> : <p>Chưa có thông tin liên hệ. Bổ sung đầu mối để xử lý khi có sự cố.</p>}
    {onSave && (draft ? <form onSubmit={save} aria-busy={busy}>
      <OperationsContactFields value={draft} onChange={setDraft} />
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu liên hệ"}</button>
        <button type="button" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Hủy</button>
      </div>
    </form> : <button type="button" onClick={() => setDraft(contact ?? EMPTY_OPERATIONS_CONTACT)}>{contact ? "Sửa liên hệ" : "Bổ sung liên hệ"}</button>)}
  </section>;
}
