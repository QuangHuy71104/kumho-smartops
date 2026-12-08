"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { ChecklistStore, WorkOrder } from "../_lib/maintenance";
import { maintenanceParts, modelKind, PART_LEVELS, type PartId } from "../_lib/maintenance-parts";
import styles from "./VehicleInspector.module.css";

const Vehicle3D = dynamic(() => import("./Vehicle3D"), {
  ssr: false,
  loading: () => <div className={styles.stage}><p className={styles.viewMessage} role="status">Đang dựng mô hình 3D…</p></div>,
});

export default function VehicleInspector({ order, orders, checklist, today, selectOrder }: {
  order: WorkOrder;
  orders: readonly WorkOrder[];
  checklist: ChecklistStore;
  today: string;
  selectOrder: (id: string) => void;
}) {
  const vehicles = [...new Map(orders.map((item) => [item.vehicleCode, item.vehicle])).entries()];
  const vehicleOrders = orders.filter((item) => item.vehicleCode === order.vehicleCode);
  const parts = maintenanceParts(vehicleOrders, checklist, today);
  const [selectedId, setSelectedId] = useState<PartId | null>(null);
  const active = parts.find((part) => part.id === selectedId) ?? parts[0];
  const work = active.order;
  const complete = active.checks.filter(({ done }) => done).length;
  const distance = work ? Math.abs(work.remainingKm).toLocaleString("vi-VN") : "";

  return <section className={styles.panel} aria-labelledby="vehicle-inspector-title">
    <div className={styles.panelHeader}>
      <div>
        <h2 id="vehicle-inspector-title">Kiểm tra phương tiện 3D</h2>
        <p>Chọn bộ phận để xem mức ưu tiên theo hạn bảo dưỡng, quãng đường và tiến độ kiểm tra.</p>
      </div>
      <label className={styles.vehicleSelect}>Chọn xe
        <select value={order.vehicleCode} onChange={(event) => {
          const selected = orders.find((item) => item.vehicleCode === event.target.value);
          if (selected) selectOrder(selected.id);
        }}>
          {vehicles.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
        </select>
      </label>
    </div>
    <div className={styles.inspectionGrid}>
      <div className={styles.modelPanel}>
        <div className={styles.modelHeading}><strong>{order.vehicle}</strong><code>{order.vehicleCode}</code></div>
        <Vehicle3D kind={modelKind(order.vehicle)} parts={parts} activePart={active.id} onSelect={setSelectedId} />
        <p className={styles.modelNote}>Mô hình minh họa vị trí bộ phận theo loại xe.</p>
      </div>
      <div className={styles.report}>
        <div className={styles.partsHeading}><h3>Bộ phận</h3></div>
        <ul className={styles.parts}>
          {parts.map((part) => <li key={part.id}>
            <button type="button" data-level={part.level} aria-pressed={part.id === active.id}
              aria-controls="maintenance-part-details" onClick={() => setSelectedId(part.id)}>
              <i aria-hidden="true" /><span>{part.label}</span><small>{PART_LEVELS[part.level].label}</small>
            </button>
          </li>)}
        </ul>
        <div className={styles.partDetails} id="maintenance-part-details" aria-live="polite">
          <h4>{active.label}</h4>
          {work ? <>
            <p><strong>{work.job}</strong> · {work.status}</p>
            {work.status !== "Hoàn tất" ? <dl>
              <div><dt>Mốc bảo dưỡng</dt><dd>{work.dueDate}</dd></div>
              <div><dt>Quãng đường</dt><dd>{work.remainingKm < 0 ? `Vượt ${distance} km`
                : work.remainingKm === 0 ? "Đã chạm ngưỡng" : `Còn ${distance} km`}</dd></div>
            </dl> : null}
            {active.checks.length ? <ul className={styles.evidence} aria-label={`Hạng mục liên quan, hoàn tất ${complete} trên ${active.checks.length}`}>
              {active.checks.map((check) => <li key={check.id} data-done={check.done}>
                <span>{check.label}</span><small>{check.done ? "Đã kiểm tra" : "Chờ kiểm tra"}</small>
              </li>)}
            </ul> : null}
            <a href="#order-detail-title" onClick={() => selectOrder(work.id)}>Xem lệnh {work.id} <span aria-hidden="true">→</span></a>
          </> : <p>Chưa có hạng mục bảo dưỡng cho bộ phận này.</p>}
        </div>
      </div>
    </div>
  </section>;
}
