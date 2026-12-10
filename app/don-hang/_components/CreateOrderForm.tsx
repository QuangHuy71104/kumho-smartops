"use client";

import { type FormEvent, useState } from "react";
import {
  CARGO_TYPES,
  SERVICE_TYPES,
  type CargoType,
  type CreateOrderInput,
  type ServiceType,
} from "../_lib/orders";
import PortalPageLink from "../../_components/PortalPageLink";
import OperationsContactFields from "../../_components/OperationsContactFields";
import { EMPTY_OPERATIONS_CONTACT } from "../../../lib/operations-contact";
import recordStyles from "../../_components/PortalRecords.module.css";
import styles from "../page.module.css";

const initialDraft = {
  customerAlias: "Công ty TNHH Thành Công",
  service: "Hàng ghép liên tỉnh" as ServiceType,
  cargo: "Kiện tổng hợp" as CargoType,
  origin: "TP. Hồ Chí Minh",
  destination: "Đồng Nai",
  pickupWindow: "",
  packageCount: "10",
  weightKg: "250",
  note: "",
  contact: EMPTY_OPERATIONS_CONTACT,
};

export default function CreateOrderForm({ onCreate }: { onCreate: (input: CreateOrderInput & { contact: typeof EMPTY_OPERATIONS_CONTACT }) => Promise<void> }) {
  const [draft, setDraft] = useState(initialDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (draft.origin.trim().toLocaleLowerCase("vi-VN") === draft.destination.trim().toLocaleLowerCase("vi-VN")) {
      setFormError("Điểm đi và điểm đến cần khác nhau trong phương án vận chuyển.");
      return;
    }

    const packageCount = Number(draft.packageCount);
    const weightKg = Number(draft.weightKg);
    if (!Number.isInteger(packageCount) || packageCount < 1 || weightKg <= 0) {
      setFormError("Số kiện và khối lượng cần lớn hơn 0; số kiện phải là số nguyên.");
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      await onCreate({ ...draft, packageCount, weightKg });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Chưa lưu được đơn. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${recordStyles.panel} ${styles.orderFormPanel}`} aria-labelledby="create-order-title" aria-describedby="create-order-description">
      <form className={styles.dialogForm} onSubmit={handleSubmit} aria-busy={saving}>
        <div className={styles.dialogHeading}>
          <div>
            <span className={styles.eyebrow}>Lệnh vận chuyển mới</span>
            <h2 id="create-order-title">Tạo đơn vận tải</h2>
            <p id="create-order-description">
              Đơn hàng sẽ được bổ sung vào danh sách vận hành sau khi xác nhận.
            </p>
          </div>
        </div>

        <div className={styles.dialogGrid}>
          <label className={styles.fieldWide}>
            <span>Tên gợi nhớ khách hàng</span>
            <input
              required
              maxLength={80}
              value={draft.customerAlias}
              onChange={(event) => setDraft((current) => ({ ...current, customerAlias: event.target.value }))}
              onFocus={() => setFormError("")}
            />
          </label>

          <label className={styles.field}>
            <span>Dịch vụ</span>
            <select
              value={draft.service}
              onChange={(event) => setDraft((current) => ({ ...current, service: event.target.value as ServiceType }))}
            >
              {SERVICE_TYPES.map((service) => <option key={service}>{service}</option>)}
            </select>
          </label>

          <label className={styles.field}>
            <span>Loại hàng</span>
            <select
              value={draft.cargo}
              onChange={(event) => setDraft((current) => ({ ...current, cargo: event.target.value as CargoType }))}
            >
              {CARGO_TYPES.map((cargo) => <option key={cargo}>{cargo}</option>)}
            </select>
          </label>

          <label className={styles.field}>
            <span>Điểm đi</span>
            <input
              required
              maxLength={80}
              value={draft.origin}
              onChange={(event) => setDraft((current) => ({ ...current, origin: event.target.value }))}
            />
          </label>

          <label className={styles.field}>
            <span>Điểm đến</span>
            <input
              required
              maxLength={80}
              value={draft.destination}
              onChange={(event) => setDraft((current) => ({ ...current, destination: event.target.value }))}
            />
          </label>

          <label className={styles.fieldWide}>
            <span>Thời gian lấy hàng dự kiến</span>
            <input
              required
              type="datetime-local"
              value={draft.pickupWindow}
              onChange={(event) => setDraft((current) => ({ ...current, pickupWindow: event.target.value }))}
            />
          </label>

          <label className={styles.field}>
            <span>Số kiện</span>
            <input
              required
              inputMode="numeric"
              min="1"
              max="9999"
              step="1"
              type="number"
              value={draft.packageCount}
              onChange={(event) => setDraft((current) => ({ ...current, packageCount: event.target.value }))}
            />
          </label>

          <label className={styles.field}>
            <span>Khối lượng (kg)</span>
            <input
              required
              inputMode="decimal"
              min="1"
              max="50000"
              step="0.1"
              type="number"
              value={draft.weightKg}
              onChange={(event) => setDraft((current) => ({ ...current, weightKg: event.target.value }))}
            />
          </label>

          <OperationsContactFields value={draft.contact} onChange={(contact) => setDraft((current) => ({ ...current, contact }))} />
          <label className={styles.fieldWide}>
            <span>Ghi chú vận hành</span>
            <textarea
              maxLength={300}
              rows={3}
              placeholder="Ví dụ: ưu tiên gom theo cụm tuyến khai thác"
              value={draft.note}
              onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
            />
          </label>
        </div>

        {formError ? <p className={styles.formError} role="alert">{formError}</p> : null}

        <div className={styles.dialogActions}>
          <PortalPageLink href="/don-hang">Hủy</PortalPageLink>
          <button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu đơn"}</button>
        </div>
      </form>
    </section>
  );
}
