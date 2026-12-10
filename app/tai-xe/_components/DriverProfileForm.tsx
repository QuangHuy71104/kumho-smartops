"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { PHONE_PATTERN } from "../../../lib/passenger-contact";
import { saveDriverAction } from "../actions";
import { availabilityOptions, shiftOptions } from "../_lib/drivers";
import { COMPLIANCE_DOCUMENTS, DRIVER_DOCUMENT_STATES } from "../_lib/compliance";
import type { DriverProfile } from "../_lib/workforce";
import styles from "../Workforce.module.css";

export default function DriverProfileForm({ driver, today }: { driver?: DriverProfile; today: string }) {
  const [error, action, pending] = useActionState(saveDriverAction.bind(null, driver?.id ?? ""), null);
  return <form className={styles.editor} action={action} aria-busy={pending} onSubmit={(event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    startTransition(() => action(values));
  }}>
    <fieldset disabled={pending}>
      <legend>Thông tin cá nhân</legend>
      <label>Họ và tên<input required minLength={2} maxLength={100} name="name" autoComplete="name" defaultValue={driver?.name} /></label>
      <label>Ngày sinh<input type="date" min="1900-01-01" max={today} required name="birthDate" defaultValue={driver?.birthDate} /></label>
      <label>Số điện thoại<input type="tel" required name="phone" pattern={PHONE_PATTERN} maxLength={32} autoComplete="tel" defaultValue={driver?.phone} /></label>
      <label>Email (không bắt buộc)<input type="email" name="email" maxLength={254} autoComplete="email" defaultValue={driver?.email} /></label>
      <label className={styles.full}>Địa chỉ<input name="address" required minLength={5} maxLength={300} autoComplete="street-address" defaultValue={driver?.address} /></label>
    </fieldset>
    <fieldset disabled={pending}>
      <legend>Giấy phép và công việc</legend>
      <label>Số giấy phép lái xe<input name="licenseNumber" required minLength={5} maxLength={32} defaultValue={driver?.licenseNumber} /></label>
      <label>Hạng giấy phép<input name="licenseClass" required maxLength={20} placeholder="Ví dụ D" defaultValue={driver?.licenseClass} /></label>
      <label>Ngày hết hạn<input type="date" name="licenseDate" required defaultValue={driver?.licenseDate} /></label>
      <label>Điểm trực<input name="homeBase" required minLength={2} maxLength={160} defaultValue={driver?.homeBase} /></label>
      <label>Trạng thái<select name="availability" defaultValue={driver?.availability ?? "Chờ xác minh"}>{availabilityOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Ca thường trực<select name="shift" defaultValue={driver?.shift ?? "Linh hoạt"}>{shiftOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Khung giờ thường trực (không bắt buộc)<input name="shiftWindow" maxLength={40} placeholder="Ví dụ 06:00–14:00" defaultValue={driver?.shiftWindow} /></label>
    </fieldset>
    <fieldset disabled={pending}>
      <legend>Xác minh giấy tờ</legend>
      {COMPLIANCE_DOCUMENTS.map(({ field, label }) => <label key={field}>{label}
        <select name={field} defaultValue={driver?.documents.find((document) => document.label === label)?.state ?? "Cần bổ sung"}>
          {DRIVER_DOCUMENT_STATES.map((state) => <option key={state}>{state}</option>)}
        </select>
      </label>)}
    </fieldset>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Lưu hồ sơ"}</button>
      <Link href={driver ? `/tai-xe/${driver.id}` : "/tai-xe"}>Hủy</Link></div>
  </form>;
}
