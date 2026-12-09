"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PHONE_PATTERN } from "../../../lib/passenger-contact";
import { CUSTOMER_TYPES } from "../_lib/customer-data";
import type { CustomerFields } from "../_lib/customer-insights";
import styles from "../Customers.module.css";

const contactInputs = [
  { name: "email", label: "Email", max: 254, type: "email" },
  { name: "phone", label: "Số điện thoại", max: 32, type: "tel" },
  { name: "address", label: "Địa chỉ", max: 300 },
  { name: "owner", label: "Người hoặc nhóm phụ trách", max: 120 },
  { name: "servicePreference", label: "Dịch vụ ưu tiên", max: 180 },
] as const;

export default function CustomerProfileForm({ customer, id }: { customer?: CustomerFields; id?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const cancelPath = id ? `/khach-hang/${id}` : "/khach-hang";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const tags = String(values.tags).split("\n").map((tag) => tag.trim()).filter(Boolean);
    if (tags.length > 12 || tags.some((tag) => tag.length > 60)) {
      setError("Tối đa 12 thẻ và 60 ký tự mỗi thẻ.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const response = await fetch(id ? `/api/manager/customers/${id}` : "/api/manager/customers", {
        method: id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...values, tags }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.detail ?? "Chưa lưu được hồ sơ. Vui lòng thử lại.");
        return;
      }
      router.push(`/khach-hang/${result.id}`);
      router.refresh();
    } catch {
      setError("Chưa lưu được hồ sơ. Vui lòng kiểm tra kết nối và thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.formPanel}`}>
      <h2>Thông tin hồ sơ</h2>
      <p className={styles.muted}>Phân khúc, rủi ro và mức hài lòng được cập nhật tự động từ dữ liệu hồ sơ.</p>
      <form className={styles.formGrid} onSubmit={submit}>
        <label>Tên khách hàng <span aria-hidden="true">*</span><input name="displayName" defaultValue={customer?.displayName} required minLength={2} maxLength={180} /></label>
        <label>Loại khách hàng<select name="type" defaultValue={customer?.type ?? CUSTOMER_TYPES[0]}>{CUSTOMER_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
        {contactInputs.map(({ name, label, max, ...options }) => (
          <label key={name}>{label}<input name={name} type={"type" in options ? options.type : "text"} defaultValue={customer?.[name]} maxLength={max}
            pattern={name === "phone" ? PHONE_PATTERN : undefined} autoComplete={name === "phone" ? "tel" : name === "email" ? "email" : undefined} />
            {name === "email" && <small>Nếu khách đặt vé trực tuyến, dùng email tài khoản đặt vé để ghép lịch sử.</small>}
          </label>
        ))}
        <label>Thẻ hồ sơ<textarea name="tags" rows={2} defaultValue={customer?.tags.join("\n")} /><small>Mỗi thẻ trên một dòng.</small></label>
        <label className={styles.full}>Ghi chú nội bộ<textarea name="note" rows={4} maxLength={2000} defaultValue={customer?.note} /></label>
        {error && <p className={`${styles.error} ${styles.full}`} role="alert">{error}</p>}
        <div className={`${styles.actions} ${styles.full}`}><Link className={styles.secondary} href={cancelPath}>Quay lại</Link><button type="submit" className={styles.primary} disabled={saving}>{saving ? "Đang lưu…" : "Lưu hồ sơ"}</button></div>
      </form>
    </section>
  );
}
