"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import PortalPageLink from "../../_components/PortalPageLink";
import listStyles from "../../_components/PortalRecords.module.css";
import { useStaffAccess } from "../../_components/access/StaffAccessProvider";
import { useWorkspaceState } from "../../_hooks/useWorkspaceState";
import {
  DISPATCH_DATES,
  DISPATCH_SHIFTS,
  DISPATCH_STATUSES,
  DISPATCH_TYPES,
  decodeStoredDispatchTasks,
  deriveLiveDispatchTasks,
  filterDispatchTasks,
  formatDispatchDate,
  getDispatchSummary,
  getUtilization,
  simulateAssignment,
  type DispatchFilters,
  type DispatchStatus,
  type DispatchTask,
  type RiskLevel,
} from "../_lib/dispatch";
import type {dispatchResources} from "../_lib/resources";
import styles from "../page.module.css";

const initialFilters: DispatchFilters = {
  date: DISPATCH_DATES[0],
  type: "Tất cả loại hình",
  status: "Tất cả trạng thái",
  shift: "Tất cả ca",
};

const statusClass: Record<DispatchStatus, string> = {
  "Chờ điều phối": styles.statusWaiting,
  "Sẵn sàng": styles.statusReady,
  "Đang chạy": styles.statusRunning,
  "Hoàn tất": styles.statusCompleted,
  "Có xung đột": styles.statusConflict,
};

const riskClass: Record<RiskLevel, string> = {
  "Ổn định": styles.riskStable,
  "Theo dõi": styles.riskWatch,
  "Cao": styles.riskHigh,
};

function StatusBadge({ status }: { status: DispatchStatus }) {
  return <span className={`${styles.statusBadge} ${statusClass[status]}`}>{status}</span>;
}

function Utilization({ task, compact = false }: { task: DispatchTask; compact?: boolean }) {
  const value = getUtilization(task);
  return (
    <div className={compact ? styles.utilizationCompact : styles.utilization}>
      <div>
        <span>{task.capacityUnit === "kg" ? "Mức tải" : "Lấp đầy"}</span>
        <strong>{value}%</strong>
      </div>
      <span
        className={value >= 90 ? styles.loadTrackRisk : styles.loadTrack}
        role="progressbar"
        aria-label={`${task.capacityUnit === "kg" ? "Mức tải" : "Mức lấp đầy"} của ${task.id}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <i style={{ width: `${value}%` }} />
      </span>
      {!compact ? <small>{task.capacityLabel}</small> : null}
    </div>
  );
}

type Resources=Awaited<ReturnType<typeof dispatchResources>>;
const emptyTasks:DispatchTask[]=[];
function decodeTasks(data:unknown){return Array.isArray(data)&&data.length===0?emptyTasks:decodeStoredDispatchTasks(data);}
function options(resources:Resources,task:DispatchTask){
 return {
 vehicles:resources.vehicles.filter(v=>v.branch===task.branch).map(v=>v.label),
 drivers:resources.drivers.filter(d=>d.branch===task.branch&&d.expiry&&d.expiry>=task.date).map(d=>d.label),
 };
}
function AssignmentPanel({
  resources,
  task,
  canAssign,
  onDenied,
  onAssign,
}: {
  resources: Resources;
  task: DispatchTask;
  canAssign: boolean;
  onDenied: () => void;
  onAssign: (task: DispatchTask, vehicle: string, driver: string) => void;
}) {
  const {vehicles,drivers}=options(resources,task);
  const vehicleDefault = vehicles.includes(task.vehicleAlias as (typeof vehicles)[number])
    ? task.vehicleAlias
    : vehicles[0];
  const driverDefault = drivers.includes(task.driverAlias as (typeof drivers)[number])
    ? task.driverAlias
    : drivers[0];

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAssign) {
      onDenied();
      return;
    }
    const data = new FormData(event.currentTarget);
    const vehicle = data.get("vehicle");
    const driver = data.get("driver");
    if (typeof vehicle === "string" && typeof driver === "string") onAssign(task, vehicle, driver);
  }

  return (
    <aside className={styles.assignmentPanel} aria-labelledby="assignment-title">
      <div className={styles.detailHeading}>
        <div>
          <span className={styles.eyebrow}>Bàn điều phối</span>
          <h2 id="assignment-title">{task.id}</h2>
          <p>{task.routeCode} · {task.type}</p>
        </div>
        <span className={`${styles.riskBadge} ${riskClass[task.risk]}`}>Rủi ro: {task.risk}</span>
      </div>

      <div className={styles.routeSummary}>
        <span><small>Điểm đi</small><strong>{task.origin}</strong></span>
        <i aria-hidden="true">→</i>
        <span><small>Điểm đến</small><strong>{task.destination}</strong></span>
      </div>

      <dl className={styles.taskFacts}>
        <div><dt>Ngày / ca</dt><dd>{formatDispatchDate(task.date)} · {task.shift}</dd></div>
        <div><dt>Khung giờ</dt><dd>{task.time}</dd></div>
        <div><dt>Xe được gán</dt><dd>{task.vehicleAlias}</dd></div>
        <div><dt>Tài xế được gán</dt><dd>{task.driverAlias}</dd></div>
      </dl>

      <Utilization task={task} />

      <section className={styles.warningSection} aria-labelledby="warning-title">
        <div className={styles.sectionHeading}>
          <h3 id="warning-title">Cảnh báo và kiểm tra</h3>
          <span>{task.warnings.length} cảnh báo</span>
        </div>
        {task.warnings.length ? (
          <ul>
            {task.warnings.map((warning) => <li key={warning}><span aria-hidden="true">!</span>{warning}</li>)}
          </ul>
        ) : (
          <p className={styles.noWarning}><span aria-hidden="true">✓</span> Chưa phát hiện xung đột trong phương án này.</p>
        )}
      </section>

      {task.id.startsWith("DP-TRP-TH-") ? (
        <PortalPageLink href={"/quan-tri/van-hanh?chuyen=" + encodeURIComponent(task.id.slice(3))}>
          Xem chuyến và điều chỉnh phân công
        </PortalPageLink>
      ) : <form className={styles.assignmentForm} key={`${task.id}-${task.vehicleAlias}-${task.driverAlias}`} onSubmit={handleSubmit}>
        <div className={styles.sectionHeading}>
          <div><h3>Gán nguồn lực</h3><p>Hệ thống sẽ kiểm tra trùng xe/tài xế trong cùng ngày và ca.</p></div>
        </div>
        <label>
          <span>Phương tiện</span>
          <select name="vehicle" defaultValue={vehicleDefault}>
            {vehicles.map((vehicle) => <option key={vehicle}>{vehicle}</option>)}
          </select>
        </label>
        <label>
          <span>Tài xế</span>
          <select name="driver" defaultValue={driverDefault}>
            {drivers.map((driver) => <option key={driver}>{driver}</option>)}
          </select>
        </label>
        <button
          className={styles.primaryButton}
          disabled={!canAssign}
          title={canAssign ? undefined : "Vai trò hiện tại không có quyền gán xe và tài xế."}
          type="submit"
        >
          Xác nhận điều phối vận hành
        </button>
        <small>Lệnh được ghi nhận vào kế hoạch nguồn lực của ca vận hành.</small>
      </form>}

      <div className={styles.detailNote}><strong>Ghi chú lệnh</strong><p>{task.note}</p></div>
    </aside>
  );
}

export default function DispatchBoard({ taskId,resources }: { taskId?: string;resources:Resources }) {
  const { can } = useStaffAccess();
  const canAssign = can("dispatch:assign");
  const canAutoAssign = can("dispatch:auto-assign");
  const [tasks, setTasks, resetTasks, loaded, loadError] = useWorkspaceState({
    stateKey: "dispatch",
    cacheKey: "ksops:transport:dispatch:v1",
    initialValue: emptyTasks,
    decode: decodeTasks,
  });
  const [filters, setFilters] = useState(initialFilters);
  const [announcement, setAnnouncement] = useState("");
  const [now, setNow] = useState(() => new Date());

  const liveTasks = useMemo(() => deriveLiveDispatchTasks(tasks, now), [now, tasks]);
  const visibleTasks = useMemo(() => filterDispatchTasks(liveTasks, filters), [filters, liveTasks]);
  const summary = useMemo(() => getDispatchSummary(liveTasks, filters.date), [filters.date, liveTasks]);
  const selectedTask = liveTasks.find((task) => task.id === taskId);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function assignTask(task: DispatchTask, vehicle: string, driver: string) {
    if (!canAssign) {
      setAnnouncement("Vai trò hiện tại không có quyền gán xe và tài xế.");
      return;
    }
    const result = simulateAssignment(tasks, task.id, vehicle, driver,resources);
    setTasks(result.tasks);
    setAnnouncement(result.message);
  }

  function autoAssignNext() {
    if (!canAutoAssign) {
      setAnnouncement("Vai trò hiện tại không có quyền tự động xếp lệnh.");
      return;
    }
    const waiting = visibleTasks.find((task) => task.status === "Chờ điều phối");
    if (!waiting) {
      setAnnouncement("Không có lệnh chờ điều phối trong bộ lọc hiện tại.");
      return;
    }
    const usedVehicles = new Set(tasks.filter((task) => task.date === waiting.date && task.shift === waiting.shift).map((task) => task.vehicleAlias));
    const usedDrivers = new Set(tasks.filter((task) => task.date === waiting.date && task.shift === waiting.shift).map((task) => task.driverAlias));
    const {vehicles,drivers}=options(resources,waiting);
    const vehicle = vehicles.find((item) => !usedVehicles.has(item));
    const driver = drivers.find((item) => !usedDrivers.has(item));
    if(!vehicle||!driver){setAnnouncement("Không đủ xe hoặc tài xế sẵn sàng trong chi nhánh.");return;}
    assignTask(waiting, vehicle, driver);
  }

  function resetBoard() {
    resetTasks();
    setFilters(initialFilters);
    setAnnouncement("Đã tải lại kế hoạch điều phối mới nhất.");
  }

  if(loadError)return <p role="alert">{loadError} <button type="button" onClick={resetTasks}>Tải lại</button></p>;
  if (taskId) {
    return <div className={styles.page}>
      <p role="status" aria-live="polite">{announcement}</p>
      {selectedTask ? <AssignmentPanel resources={resources}
        task={selectedTask}
        canAssign={canAssign && !!options(resources,selectedTask).vehicles.length && !!options(resources,selectedTask).drivers.length}
        onAssign={assignTask}
        onDenied={() => setAnnouncement("Vai trò hiện tại không có quyền gán xe và tài xế.")}
      /> : <p role="status">{loaded ? "Không tìm thấy lệnh điều phối." : "Đang tải lệnh điều phối…"}</p>}
    </div>;
  }

  return (
    <div className={styles.page}>
      <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">{announcement}</p>

      <section className={styles.hero} aria-labelledby="dispatch-hero-title">
        <div>
          <span className={styles.eyebrow}>ĐIỀU PHỐI ĐA DỊCH VỤ</span>
          <h2 id="dispatch-hero-title">Cân bằng chuyến, xe và tài xế</h2>
          <p>Chuyến cố định · Xe hợp đồng · Hàng hóa</p>
        </div>
        <div className={styles.heroActions}>
          <button className={styles.ghostButtonDark} type="button" onClick={resetBoard}>Tải lại kế hoạch</button>
          <button
            className={styles.heroButton}
            disabled={!canAutoAssign}
            title={canAutoAssign ? undefined : "Vai trò hiện tại không có quyền tự động xếp lệnh."}
            type="button"
            onClick={autoAssignNext}
          >
            <span aria-hidden="true">↯</span> Tự xếp lệnh tiếp theo
          </button>
        </div>
      </section>

      <section className={styles.metrics} aria-label={`Tổng hợp điều phối ngày ${formatDispatchDate(filters.date)}`}>
        <article className={styles.metricCard}><span className={styles.metricIcon}>CA</span><div><p>Lệnh trong ngày</p><strong>{summary.total}</strong><small>tất cả loại hình</small></div></article>
        <article className={styles.metricCard}><span className={`${styles.metricIcon} ${styles.metricGreen}`}>✓</span><div><p>Đã sẵn sàng</p><strong>{summary.ready}</strong><small>đủ xe và tài xế</small></div></article>
        <article className={styles.metricCard}><span className={`${styles.metricIcon} ${styles.metricBlue}`}>→</span><div><p>Đang chạy</p><strong>{summary.running}</strong><small>trong ca hiện tại</small></div></article>
        <article className={styles.metricCard}><span className={`${styles.metricIcon} ${styles.metricAmber}`}>!</span><div><p>Cần can thiệp</p><strong>{summary.attention}</strong><small>chờ gán hoặc rủi ro cao</small></div></article>
      </section>

      <section className={styles.boardPanel} aria-labelledby="dispatch-board-title">
        <div className={styles.panelHeading}>
          <div><span className={styles.eyebrow}>Bảng ca</span><h2 id="dispatch-board-title">Điều phối theo thời gian</h2><p>Mở một lệnh để xem tải, cảnh báo và gán xe, tài xế.</p></div>
          <span className={styles.resultCount} role="status" aria-live="polite">{visibleTasks.length} lệnh phù hợp</span>
        </div>

        <div className={styles.filters}>
          <label><span>Ngày khai thác</span><select value={filters.date} onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value as DispatchFilters["date"] }))}>{DISPATCH_DATES.map((date) => <option value={date} key={date}>{formatDispatchDate(date)}</option>)}</select></label>
          <label><span>Loại hình</span><select value={filters.type} onChange={(event) => setFilters((current) => ({ ...current, type: event.target.value as DispatchFilters["type"] }))}><option>Tất cả loại hình</option>{DISPATCH_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
          <label><span>Ca thời gian</span><select value={filters.shift} onChange={(event) => setFilters((current) => ({ ...current, shift: event.target.value as DispatchFilters["shift"] }))}><option>Tất cả ca</option>{DISPATCH_SHIFTS.map((shift) => <option key={shift}>{shift}</option>)}</select></label>
          <label><span>Trạng thái</span><select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as DispatchFilters["status"] }))}><option>Tất cả trạng thái</option>{DISPATCH_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
          <button className={styles.clearButton} type="button" onClick={() => setFilters((current) => ({ ...initialFilters, date: current.date }))}>Xóa lọc</button>
        </div>

        {visibleTasks.length ? <div className={listStyles.tableWrap}>
          <table className={listStyles.table} aria-labelledby="dispatch-board-title">
            <thead><tr>{["Lệnh", "Tuyến", "Ca làm", "Trạng thái", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{visibleTasks.map((task) => <tr key={task.id}>
              <td><strong>{task.id}</strong><small>{task.type}</small><small className={listStyles.mobileInfo}>{task.origin} → {task.destination} · {task.status}</small></td>
              <td>{task.origin} → {task.destination}<small>{task.routeCode}</small></td>
              <td>{task.shift}<small>{task.time}</small></td>
              <td><StatusBadge status={task.status} />{task.warnings.length > 0 && <small>{task.warnings.length} cảnh báo</small>}</td>
              <td><PortalPageLink href={`/dieu-phoi/${encodeURIComponent(task.id)}`} label={`Xem thêm lệnh ${task.id}`}>Xem thêm</PortalPageLink></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className={listStyles.empty}>Chưa có lệnh phù hợp.</p>}
      </section>
    </div>
  );
}
