"use client";

import { type OperationsContact } from "../../lib/operations-contact";
import { PHONE_PATTERN } from "../../lib/passenger-contact";
import CustomerPhoneLookup from "./CustomerPhoneLookup";
import styles from "./OperationsContactFields.module.css";

export default function OperationsContactFields({ value, onChange, lookup = true }: {
  value: OperationsContact; onChange: (contact: OperationsContact) => void; lookup?: boolean;
}) {
  return <fieldset className={styles.contactFields}>
    <legend>Thông tin liên hệ</legend>
    <div className={styles.grid}>
      {lookup ? <CustomerPhoneLookup scope="manager" value={value.phone}
        onChange={(phone) => onChange({ ...value, phone })}
        onContact={(contact) => { if (contact) onChange({ name: contact.name.slice(0, 100), phone: contact.phone, email: contact.email }); }} />
        : <label>Số điện thoại<input type="tel" autoComplete="tel" pattern={PHONE_PATTERN} name="contactPhone" required maxLength={32}
          value={value.phone} onChange={(event) => onChange({ ...value, phone: event.target.value })} /></label>}
      <label>Họ tên người liên hệ<input autoComplete="name" name="contactName" required minLength={2} maxLength={100}
        value={value.name} onChange={(event) => onChange({ ...value, name: event.target.value })} /></label>
      <label>Email (không bắt buộc)<input type="email" autoComplete="email" name="contactEmail" maxLength={254} value={value.email ?? ""}
        onChange={(event) => onChange({ ...value, email: event.target.value })} /></label>
    </div>
  </fieldset>;
}
