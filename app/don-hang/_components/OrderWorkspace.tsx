"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import PortalPageLink from "../../_components/PortalPageLink";
import listStyles from "../../_components/PortalRecords.module.css";
import { useStaffAccess } from "../../_components/access/StaffAccessProvider";
import { operationRequest, useOperationalRecords } from "../../_hooks/useOperationalRecords";
import OperationsContactCard from "../../_components/OperationsContactCard";
import type { OperationsContact } from "../../../lib/operations-contact";
import CreateOrderForm from "./CreateOrderForm";
import {
  ORDER_STATUSES,
  SERVICE_TYPES,
  filterOrders,
  formatDateTime,
  formatWeight,
  getNextOrderStatus,
  getOrderSummary,
  type CreateOrderInput,
  type OrderFilters,
  type OrderStatus,
  type SlaState,
  type TransportOrder,
} from "../_lib/orders";
import styles from "../page.module.css";

const initialFilters: OrderFilters = {
  query: "",
  status: "Tất cả trạng thái",
  service: "Tất cả dịch vụ",
};
const ordersPath = "/api/manager/operations/orders";

const statusClass: Record<OrderStatus, string> = {
  "Mới tiếp nhận": styles.statusNew,
  "Đã xác nhận": styles.statusConfirmed,
  "Đang lấy hàng": styles.statusPickup,
  "Đang vận chuyển": styles.statusTransit,
  "Hoàn tất": styles.statusDone,
  "Cần xử lý": styles.statusRisk,
};

const slaClass: Record<SlaState, string> = {
  "Trong SLA": styles.slaSafe,
  "Sắp đến hạn": styles.slaWarning,
  "Trễ SLA": styles.slaLate,
};

const workflow: OrderStatus[] = [
  "Mới tiếp nhận",
  "Đã xác nhận",
  "Đang lấy hàng",
  "Đang vận chuyển",
  "Hoàn tất",
];

function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`${styles.statusBadge} ${statusClass[status]}`}>{status}</span>;
}

function SlaBadge({ state }: { state: SlaState }) {
  return <span className={`${styles.slaBadge} ${slaClass[state]}`}>{state}</span>;
}

function OrderDetail({
  order,
  onAdvance,
  canAdvance,
  onSaveContact,
}: {
  order: TransportOrder;
  onAdvance: (order: TransportOrder) => void;
  canAdvance: boolean;
  onSaveContact: (contact: OperationsContact) => Promise<void>;
}) {
  const nextStatus = getNextOrderStatus(order.status);
  const activeIndex = workflow.indexOf(order.status);

  return (
    <section className={styles.detailPanel} aria-labelledby="order-detail-title">
      <div className={styles.detailHeading}>
        <div>
          <span className={styles.eyebrow}>Chi tiết lệnh vận chuyển</span>
          <h2 id="order-detail-title">{order.id}</h2>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div className={styles.routeCard}>
        <div className={styles.routeNodes} aria-hidden="true">
          <span>ĐI</span><i /><span>ĐẾN</span>
        </div>
        <div className={styles.routeCopy}>
          <strong>{order.origin}</strong>
          <span>{order.distanceLabel}</span>
          <strong>{order.destination}</strong>
        </div>
      </div>

      <dl className={styles.detailGrid}>
        <div><dt>Khách hàng</dt><dd>{order.customerAlias}</dd></div>
        <div><dt>Dịch vụ</dt><dd>{order.service}</dd></div>
        <div><dt>Loại hàng</dt><dd>{order.cargo}</dd></div>
        <div><dt>Quy mô</dt><dd>{order.packageCount} kiện · {formatWeight(order.weightKg)}</dd></div>
        <div><dt>Lấy hàng</dt><dd>{order.pickupWindow}</dd></div>
        <div><dt>Hạn SLA</dt><dd>{formatDateTime(order.slaDeadline)} · <SlaBadge state={order.slaState} /></dd></div>
        <div className={styles.detailWide}><dt>Phụ trách</dt><dd>{order.assigneeAlias}</dd></div>
        <div className={styles.detailWide}><dt>Ghi chú an toàn</dt><dd>{order.note}</dd></div>
      </dl>
      <OperationsContactCard contact={order.contact} onSave={onSaveContact} />

      <div className={styles.progressBlock}>
        <div className={styles.sectionTitleRow}>
          <h3>Tiến trình xử lý</h3>
          <span>{order.source === "local-demo" ? "Tạo lúc này" : "Đồng bộ hệ thống"}</span>
        </div>
        {order.status === "Cần xử lý" ? (
          <div className={styles.exceptionNote} role="note">
            <strong>Đang ở luồng ngoại lệ</strong>
            <p>Xác nhận xử lý để đưa đơn về bước “Đã xác nhận”.</p>
          </div>
        ) : (
          <ol className={styles.timeline} aria-label="Các bước xử lý đơn hàng">
            {workflow.map((step, index) => {
              const state = index < activeIndex ? "done" : index === activeIndex ? "current" : "pending";
              return (
                <li className={styles[`timeline_${state}`]} key={step} aria-current={state === "current" ? "step" : undefined}>
                  <span aria-hidden="true">{state === "done" ? "✓" : index + 1}</span>
                  <p>{step}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className={styles.detailActions}>
        <button
          className={styles.primaryButton}
          type="button"
          disabled={!nextStatus || !canAdvance}
          title={!canAdvance ? "Vai trò hiện tại không có quyền chuyển trạng thái đơn" : undefined}
          onClick={() => onAdvance(order)}
        >
          {nextStatus ? `Chuyển sang “${nextStatus}”` : "Đơn đã hoàn tất"}
        </button>
        <small>Trạng thái mới được ghi nhận vào nhật ký vận hành.</small>
      </div>
    </section>
  );
}

export default function OrderWorkspace({ orderId, create = false }: { orderId?: string; create?: boolean }) {
  const router = useRouter();
  const { can } = useStaffAccess();
  const canCreateOrder = can("cargo-order:create");
  const { records: orders, setRecords, loaded, loadError, reload } = useOperationalRecords<TransportOrder>(ordersPath, !create);
  const [filters, setFilters] = useState(initialFilters);
  const [announcement, setAnnouncement] = useState("");
  const summary = useMemo(() => getOrderSummary(orders), [orders]);
  const visibleOrders = useMemo(() => filterOrders(orders, filters), [filters, orders]);
  const selectedOrder = orders.find((order) => order.id === orderId);

  async function handleCreate(input: CreateOrderInput & { contact: OperationsContact }) {
    const { id } = await operationRequest<{ id: string }>(ordersPath, "POST", input);
    router.push(`/don-hang/${encodeURIComponent(id)}`);
  }

  async function handleAdvance(order: TransportOrder) {
    const permission = order.status === "Cần xử lý"
      ? "cargo-order:resolve-exception"
      : "cargo-order:transition";
    if (!can(permission)) {
      setAnnouncement("Không thể chuyển trạng thái: vai trò hiện tại không có quyền.");
      return;
    }
    const nextStatus = getNextOrderStatus(order.status);
    if (!nextStatus) return;
    try {
      await operationRequest(`${ordersPath}/${encodeURIComponent(order.id)}`, "PATCH", { action: "advance", status: order.status });
      setRecords((current) => current.map((item) => item.id === order.id ? { ...item, status: nextStatus } : item));
      setAnnouncement(`${order.id} đã chuyển sang trạng thái ${nextStatus}.`);
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : "Chưa chuyển được trạng thái.");
      await reload();
    }
  }

  async function saveContact(order: TransportOrder, contact: OperationsContact) {
    await operationRequest(`${ordersPath}/${encodeURIComponent(order.id)}`, "PATCH", { action: "contact", contact });
    setRecords((current) => current.map((item) => item.id === order.id ? { ...item, contact } : item));
  }

  if (create) return canCreateOrder ? <CreateOrderForm onCreate={handleCreate} />
    : <p role="status">Vai trò hiện tại không có quyền tạo đơn hàng.</p>;

  if (loadError) return <div role="alert"><p>{loadError}</p><button type="button" onClick={() => void reload()}>Thử lại</button></div>;

  if (orderId) return <div className={styles.page}>
    <p role="status" aria-live="polite">{announcement}</p>
    {selectedOrder ? <OrderDetail
      order={selectedOrder}
      onAdvance={handleAdvance}
      onSaveContact={(contact) => saveContact(selectedOrder, contact)}
      canAdvance={can(selectedOrder.status === "Cần xử lý" ? "cargo-order:resolve-exception" : "cargo-order:transition")}
    /> : <p role="status">{loaded ? "Không tìm thấy đơn vận tải." : "Đang tải đơn vận tải…"}</p>}
  </div>;

  return (
    <div className={styles.page}>
      <section className={styles.metrics} aria-label="Tổng hợp đơn vận tải">
        <article className={styles.metricCard}>
          <span className={styles.metricIcon}>ĐH</span>
          <div><p>Tổng đơn đang quản lý</p><strong>{summary.total}</strong><small>trong phạm vi đang phụ trách</small></div>
        </article>
        <article className={styles.metricCard}>
          <span className={`${styles.metricIcon} ${styles.metricBlue}`}>→</span>
          <div><p>Đơn đang hoạt động</p><strong>{summary.active}</strong><small>chưa hoàn tất / ngoại lệ</small></div>
        </article>
        <article className={styles.metricCard}>
          <span className={`${styles.metricIcon} ${styles.metricAmber}`}>!</span>
          <div><p>Cần chú ý SLA</p><strong>{summary.atRisk}</strong><small>sắp hạn, trễ hoặc ngoại lệ</small></div>
        </article>
        <article className={styles.metricCard}>
          <span className={`${styles.metricIcon} ${styles.metricGreen}`}>LM</span>
          <div><p>Đơn chặng cuối</p><strong>{summary.lastMile}</strong><small>tuyến giao chặng cuối</small></div>
        </article>
      </section>

      <section className={styles.controlPanel} aria-labelledby="order-list-title">
        <div className={styles.panelHeading}>
          <div>
            <span className={styles.eyebrow}>Không gian tác nghiệp</span>
            <h2 id="order-list-title">Danh sách đơn vận tải</h2>
            <p>Tìm bằng mã đơn, khách hàng, hàng hóa hoặc tuyến vận chuyển.</p>
          </div>
          <div className={listStyles.actions}>
            <span className={styles.resultCount} role="status" aria-live="polite">{visibleOrders.length} kết quả</span>
            {canCreateOrder && <PortalPageLink href="/don-hang/them" primary>+ Tạo đơn</PortalPageLink>}
          </div>
        </div>

        <div className={styles.filters}>
          <label className={styles.searchField} htmlFor="order-search">
            <span>Tìm đơn</span>
            <div>
              <i aria-hidden="true">⌕</i>
              <input
                id="order-search"
                type="search"
                placeholder="Mã đơn, tuyến hoặc hàng hóa…"
                value={filters.query}
                onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
              />
              <kbd aria-label="Phím tắt Control hoặc Command K">⌘ K</kbd>
            </div>
          </label>
          <label className={styles.filterField}>
            <span>Trạng thái</span>
            <select
              value={filters.status}
              onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as OrderFilters["status"] }))}
            >
              <option>Tất cả trạng thái</option>
              {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className={styles.filterField}>
            <span>Dịch vụ</span>
            <select
              value={filters.service}
              onChange={(event) => setFilters((current) => ({ ...current, service: event.target.value as OrderFilters["service"] }))}
            >
              <option>Tất cả dịch vụ</option>
              {SERVICE_TYPES.map((service) => <option key={service}>{service}</option>)}
            </select>
          </label>
          <button className={styles.clearButton} type="button" onClick={() => setFilters(initialFilters)}>Xóa lọc</button>
        </div>

        {visibleOrders.length > 0 ? <div className={listStyles.tableWrap}>
          <table className={listStyles.table} aria-labelledby="order-list-title">
            <thead><tr>{["Đơn hàng", "Tuyến", "Trạng thái", "Hạn xử lý", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{visibleOrders.map((order) => <tr key={order.id}>
              <td><strong>{order.id}</strong><small>{order.customerAlias} · {order.service}</small><small className={listStyles.mobileInfo}>{order.origin} → {order.destination} · {order.status}</small></td>
              <td>{order.origin} → {order.destination}<small>{order.cargo} · {formatWeight(order.weightKg)}</small></td>
              <td><StatusBadge status={order.status} /></td>
              <td><SlaBadge state={order.slaState} /><small>{order.pickupWindow}</small></td>
              <td><PortalPageLink href={`/don-hang/${order.id}`} label={`Xem thêm đơn ${order.id}`}>Xem thêm</PortalPageLink></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className={listStyles.empty}>Chưa có đơn phù hợp.</p>}
      </section>
    </div>
  );
}
