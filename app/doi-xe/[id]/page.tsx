import { getStaffPool } from "../../../lib/server/db/staff-pool";
import { readFleet } from "../../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../../lib/supabase/server";
import PortalPageLink from "../../../app/_components/PortalPageLink";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { type VehicleStatus } from "../_lib/fleet";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Chi tiết phương tiện" };

const statusClass: Record<VehicleStatus, string> = {
  "Sẵn sàng": styles.statusReady,
  "Đang chạy": styles.statusRunning,
  "Bảo dưỡng": styles.statusMaintenance,
};

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaffPage("vehicle:read");
  const selectedVehicle = (await readFleet(getStaffPool())).find((vehicle) => vehicle.id === id);
  if (!selectedVehicle) notFound();

  return <PortalRecordPage activePath="/doi-xe" title="Chi tiết phương tiện" actions={<PortalPageLink href={`/doi-xe/cap-nhat?xe=${encodeURIComponent(id)}`}>Cập nhật xe</PortalPageLink>}>
        <section className={styles.detail} aria-labelledby="vehicle-detail-title">
          <div className={styles.detailTop}>
            <span className={styles.vehicleBadge} aria-hidden="true">{selectedVehicle.type === "Xe hàng" ? "HH" : "XE"}</span>
            <span className={`${styles.status} ${statusClass[selectedVehicle.status]}`}><i aria-hidden="true" />{selectedVehicle.status}</span>
          </div>
          <p className={styles.detailKicker}>Hồ sơ phương tiện</p>
          <h2 id="vehicle-detail-title">{selectedVehicle.name}</h2>
          <code>{selectedVehicle.id}</code>
          <div className={styles.detailReadiness}>
            <div><span>Mức sẵn sàng</span><strong>{selectedVehicle.readiness}%</strong></div>
            <div className={styles.largeTrack}><span style={{ "--value": `${selectedVehicle.readiness}%` } as CSSProperties} /></div>
          </div>
          <dl className={styles.detailList}>
            <div><dt>Loại / sức chứa</dt><dd>{selectedVehicle.type}<small>{selectedVehicle.capacity}</small></dd></div>
            <div><dt>Vị trí hiện tại</dt><dd>{selectedVehicle.depot}</dd></div>
            <div><dt>Người điều khiển</dt><dd>{selectedVehicle.driver}</dd></div>
            <div><dt>Công việc hiện tại</dt><dd>{selectedVehicle.assignment}</dd></div>
          </dl>
          <div className={styles.milestone}><span aria-hidden="true">→</span><div><small>Mốc tiếp theo</small><strong>{selectedVehicle.nextMilestone}</strong></div></div>
          <div className={styles.technicalGrid}>
            <div><span>ODO hiện tại</span><strong>{selectedVehicle.odometer.toLocaleString("vi-VN")} km</strong></div>
            <div><span>Còn đến bảo dưỡng</span><strong className={selectedVehicle.serviceRemaining <= 0 ? styles.dangerText : undefined}>{selectedVehicle.serviceRemaining <= 0 ? "Đến hạn" : `${selectedVehicle.serviceRemaining.toLocaleString("vi-VN")} km`}</strong></div>
          </div>
          <p className={styles.inspection}>Kiểm tra gần nhất · {selectedVehicle.lastInspection}</p>
        </section>
  </PortalRecordPage>;
}
