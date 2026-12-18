"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import PortalPageLink from "../../_components/PortalPageLink";
import recordStyles from "../../_components/PortalRecords.module.css";
import { useStaffAccess } from "../../_components/access/StaffAccessProvider";
import { useWorkspaceState } from "../../_hooks/useWorkspaceState";
import { CHECKLIST_STORAGE_KEY, decodeChecklistStore, EMPTY_CHECKLIST_STORE, filterWorkOrders, priorityOptions, statusOptions, summarizeMaintenance } from "../_lib/maintenance";
import type { ChecklistStore, MaintenanceSnapshot, WorkOrder, WorkOrderPriority, WorkOrderStatus } from "../_lib/maintenance";
import styles from "../page.module.css";
import VehicleInspector from "./VehicleInspector";

const statusClass: Record<WorkOrderStatus, string> = {
  "Quá hạn": styles.statusOverdue,
  "Sắp đến hạn": styles.statusDue,
  "Đang thực hiện": styles.statusProgress,
  "Đã lên lịch": styles.statusPlanned,
  "Hoàn tất": styles.statusDone,
};

const priorityClass: Record<WorkOrderPriority, string> = {
  "Khẩn": styles.priorityCritical,
  "Cao": styles.priorityHigh,
  "Trung bình": styles.priorityMedium,
  "Thấp": styles.priorityLow,
};

export default function MaintenanceDashboard({ workOrders }: { workOrders: readonly WorkOrder[] }) {
  const maintenanceSummary = summarizeMaintenance(workOrders);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Tất cả");
  const [priority, setPriority] = useState("Tất cả");
  const filteredOrders = useMemo(() => filterWorkOrders(workOrders, search, status, priority), [priority, search, status, workOrders]);

  function resetFilters() { setSearch(""); setStatus("Tất cả"); setPriority("Tất cả"); }

  return (
    <div className={styles.page}>
      <section className={styles.metrics} aria-label="Chỉ số bảo dưỡng">
        <article><span>WO</span><div><p>Lệnh đang mở</p><strong>{maintenanceSummary.open}</strong><small>lệnh công việc đang theo dõi</small></div></article>
        <article><span className={styles.blue}>→</span><div><p>Đang thực hiện</p><strong>{maintenanceSummary.inProgress}</strong><small>3 khoang xưởng đang hoạt động</small></div></article>
        <article><span className={styles.amber}>!</span><div><p>Sắp đến hạn</p><strong>{maintenanceSummary.dueSoon}</strong><small>Theo ngày hoặc quãng đường</small></div></article>
        <article><span className={styles.red}>×</span><div><p>Quá hạn</p><strong>{maintenanceSummary.overdue}</strong><small>Cần khóa điều phối xe</small></div></article>
      </section>
        <section className={styles.orders} aria-labelledby="orders-title">
          <div className={styles.sectionHeading}><div><span>LỆNH BẢO DƯỠNG</span><h2 id="orders-title">Danh sách công việc</h2><p>Mở phiếu để xem mô hình 3D và cập nhật tiến độ.</p></div><b role="status" aria-live="polite">{filteredOrders.length} kết quả</b></div>
          <div className={styles.filters} role="search" aria-label="Tìm và lọc lệnh bảo dưỡng">
            <label className={styles.searchField} htmlFor="maintenance-search"><span aria-hidden="true">⌕</span><span className={styles.srOnly}>Tìm lệnh bảo dưỡng</span><input id="maintenance-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã lệnh, xe, hạng mục..." /></label>
            <label><span className={styles.srOnly}>Trạng thái</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>Tất cả</option>{statusOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span className={styles.srOnly}>Ưu tiên</span><select value={priority} onChange={(event) => setPriority(event.target.value)}><option>Tất cả</option>{priorityOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
            <button type="button" onClick={resetFilters}>Đặt lại</button>
          </div>
          <div className={recordStyles.tableWrap}>
            <table className={recordStyles.table}><caption className={styles.srOnly}>Danh sách lệnh bảo dưỡng</caption><thead><tr><th scope="col">Lệnh bảo dưỡng</th><th scope="col">Phương tiện</th><th scope="col">Hạn / km còn lại</th><th scope="col">Ưu tiên</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead><tbody>
              {filteredOrders.map((order) => <tr key={order.id}><td><strong>{order.job}</strong><small>{order.id}</small><small className={recordStyles.mobileInfo}>{order.vehicle} · {order.status}</small></td><td><strong>{order.vehicle}</strong><small>{order.vehicleCode}</small></td><td><time>{order.dueDate}</time><small className={order.remainingKm <= 0 ? styles.dangerText : undefined}>{order.remainingKm <= 0 ? "Đã đến ngưỡng" : `${order.remainingKm.toLocaleString("vi-VN")} km`}</small></td><td><span className={`${styles.priority} ${priorityClass[order.priority]}`}>{order.priority}</span></td><td><span className={`${styles.status} ${statusClass[order.status]}`}><i aria-hidden="true" />{order.status}</span></td><td><PortalPageLink href={`/bao-duong/${order.id}`} label={`Xem thêm lệnh ${order.id}`}>Xem thêm</PortalPageLink></td></tr>)}
            </tbody></table>
          </div>
          {filteredOrders.length === 0 ? <div className={styles.empty} role="status"><strong>Không có lệnh phù hợp</strong><p>Thử thay đổi bộ lọc.</p><button type="button" onClick={resetFilters}>Xóa bộ lọc</button></div> : null}
        </section>
    </div>
  );
}

function effectiveChecklist(order: WorkOrder, store: ChecklistStore) {
  return order.checklist.map((item) => ({ ...item, done: store[order.id]?.[item.id] ?? item.done }));
}

export function MaintenanceDetails({ selectedOrder, workOrders, today }: {
  selectedOrder: WorkOrder;
  workOrders: readonly WorkOrder[];
  today: string;
}) {
  const router = useRouter();
  const { can } = useStaffAccess();
  const [checklistStore, setChecklistStore,,loaded,loadError] = useWorkspaceState({
    stateKey: "maintenance-checklists",
    cacheKey: CHECKLIST_STORAGE_KEY,
    initialValue: EMPTY_CHECKLIST_STORE,
    decode: decodeChecklistStore,
  });
  const canUpdateChecklist = loaded && can("maintenance:update-checklist");
  const selectedChecklist = effectiveChecklist(selectedOrder, checklistStore);
  const completedItems = selectedChecklist.filter((item) => item.done).length;
  const completion = selectedChecklist.length ? Math.round(completedItems / selectedChecklist.length * 100) : 0;

  function toggleChecklist(itemId: string) {
    if (!canUpdateChecklist) return;
    const currentOrderState = Object.fromEntries(selectedChecklist.map((item) => [item.id, item.done]));
    setChecklistStore((current) => ({ ...current, [selectedOrder.id]: { ...currentOrderState, [itemId]: !currentOrderState[itemId] } }));
  }

  function resetChecklist() {
    if (!canUpdateChecklist) return;
    setChecklistStore((current) => {
      const next = { ...current };
      delete next[selectedOrder.id];
      return next;
    });
  }

  return (
    <div className={styles.page}>
      {loadError && <p role="alert">{loadError}</p>}
      <VehicleInspector key={selectedOrder.vehicleCode} order={selectedOrder} orders={workOrders}
        checklist={checklistStore} today={today} selectOrder={(id) => router.push(`/bao-duong/${encodeURIComponent(id)}`)} />
        <section className={styles.detail} aria-labelledby="order-detail-title">
          <div className={styles.detailTop}><span className={styles.orderBadge} aria-hidden="true">WO</span><span className={`${styles.status} ${statusClass[selectedOrder.status]}`}><i aria-hidden="true" />{selectedOrder.status}</span></div>
          <p>Phiếu công việc</p><h2 id="order-detail-title">{selectedOrder.job}</h2><code>{selectedOrder.id}</code>
          <div className={styles.vehicleBox}><span>Phương tiện</span><strong>{selectedOrder.vehicle}</strong><code>{selectedOrder.vehicleCode}</code></div>
          <dl><div><dt>Ưu tiên</dt><dd><span className={`${styles.priority} ${priorityClass[selectedOrder.priority]}`}>{selectedOrder.priority}</span></dd></div><div><dt>Kỹ thuật phụ trách</dt><dd>{selectedOrder.technician}</dd></div><div><dt>Khoang xưởng</dt><dd>{selectedOrder.bay}</dd></div><div><dt>Thời lượng dự kiến</dt><dd>{selectedOrder.duration}</dd></div><div><dt>Ngưỡng ODO</dt><dd>{selectedOrder.dueOdometer.toLocaleString("vi-VN")} km</dd></div></dl>

          <section className={styles.checklist} aria-labelledby="checklist-title">
            <div className={styles.checklistHeading}><div><h3 id="checklist-title">Danh mục kiểm tra</h3><span aria-live="polite">{completedItems}/{selectedChecklist.length} hoàn tất</span></div><button type="button" onClick={resetChecklist} disabled={!canUpdateChecklist}>Khôi phục</button></div>
            <div className={styles.progressTrack} role="progressbar" aria-label="Tiến độ checklist" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion} aria-valuetext={`${completion} phần trăm`}><span style={{ "--progress": `${completion}%` } as CSSProperties} /></div>
            <p className={styles.srOnly} id="maintenance-checklist-permission">Vai trò hiện tại không có quyền cập nhật danh mục bảo dưỡng.</p>
            <div className={styles.checkItems}>{selectedChecklist.map((item) => <label key={item.id}><input type="checkbox" checked={item.done} disabled={!canUpdateChecklist} aria-describedby={!canUpdateChecklist ? "maintenance-checklist-permission" : undefined} title={canUpdateChecklist ? undefined : "Vai trò hiện tại không có quyền cập nhật danh mục bảo dưỡng."} onChange={() => toggleChecklist(item.id)} /><span aria-hidden="true">✓</span><strong>{item.label}</strong></label>)}</div>
            <p>Tự động lưu sau mỗi cập nhật.</p>
          </section>
        </section>
    </div>
  );
}

export function MaintenanceSchedule({ snapshot }: { snapshot: MaintenanceSnapshot }) {
  const { mileageAlerts, schedule } = snapshot;

  return <div className={styles.page}>
      <section className={styles.scheduleStrip} aria-labelledby="workshop-schedule-title">
        <div className={styles.sectionHeading}><div><h2 id="workshop-schedule-title">Lịch xưởng</h2></div></div>
        <div>{schedule.map((item) => <article key={`${item.day}-${item.time}-${item.title}`}><span><strong>{item.day}</strong><small>{item.month}</small></span><div><time>{item.time}</time><strong>{item.title}</strong><small>{item.team}</small></div></article>)}</div>
      </section>
      <section className={styles.alerts} aria-labelledby="mileage-alert-title">
        <div className={styles.sectionHeading}><div><span>PHÂN TÍCH QUÃNG ĐƯỜNG</span><h2 id="mileage-alert-title">Cảnh báo quãng đường</h2><p>Theo lịch khai thác gần nhất của từng xe.</p></div><b>{mileageAlerts.length} cảnh báo</b></div>
        <div className={styles.alertGrid}>
          {mileageAlerts.map((order) => {
            const days = order.remainingKm <= 0 ? 0 : Math.ceil(order.remainingKm / order.dailyKm);
            return <article key={order.id}><span className={order.remainingKm <= 0 ? styles.alertCritical : styles.alertWarn} aria-hidden="true">{order.remainingKm <= 0 ? "!" : "KM"}</span><div><strong>{order.vehicle}</strong><code>{order.vehicleCode}</code><p>{order.dailyKm} km/ngày · {order.remainingKm <= 0 ? "Đã chạm ngưỡng bảo dưỡng" : `Còn ${order.remainingKm} km`}</p></div><em>{days === 0 ? "Xử lý ngay" : `≈ ${days} ngày`}</em><PortalPageLink href={`/bao-duong/${order.id}`}>Xem lệnh</PortalPageLink></article>;
          })}
        </div>
      </section>
  </div>;
}
