"use client";

import { type FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import PortalPageLink from "../../_components/PortalPageLink";
import recordStyles from "../../_components/PortalRecords.module.css";
import { useStaffAccess } from "../../_components/access/StaffAccessProvider";
import { operationRequest, useOperationalRecords } from "../../_hooks/useOperationalRecords";
import OperationsContactFields from "../../_components/OperationsContactFields";
import OperationsContactCard from "../../_components/OperationsContactCard";
import { EMPTY_OPERATIONS_CONTACT, type OperationsContact } from "../../../lib/operations-contact";
import { addOperatingDays, operatingDate } from "../../_lib/operating-time";
import {
  CONTRACT_FILTERS,
  CONTRACT_STAGES,
  DESTINATION_OPTIONS,
  EMPTY_CONTRACT_DRAFT,
  formatContractDate,
  formatContractValue,
  nextContractStage,
  PICKUP_OPTIONS,
  validateContractDraft,
  vehicleCapacity,
  type ContractDraft,
  type ContractRequest,
  type CustomerGroupType,
  type VehicleOption,
} from "../_lib/contract-data";
import styles from "../Contracts.module.css";

const contractsPath = "/api/manager/operations/contracts";

export default function ContractPipelineClient({ requestId, create = false }: { requestId?: string; create?: boolean }) {
  const router = useRouter();
  const { can } = useStaffAccess();
  const canCreateContract = can("contract:create");
  const canTransitionContract = can("contract:transition");
  const { records: requests, setRecords, loaded, loadError, reload } = useOperationalRecords<ContractRequest>(contractsPath, !create);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof CONTRACT_FILTERS)[number]>("Tất cả");
  const [draft, setDraft] = useState<ContractDraft>(() => ({
    ...EMPTY_CONTRACT_DRAFT, startDate: operatingDate(), endDate: addOperatingDays(operatingDate(), 1),
  }));
  const [contact, setContact] = useState(EMPTY_OPERATIONS_CONTACT);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    return requests.filter((request) => (statusFilter === "Tất cả" || request.status === statusFilter)
      && (!normalized || [request.id, request.title, request.groupType, request.owner, request.destination].join(" ").toLocaleLowerCase("vi").includes(normalized)));
  }, [query, requests, statusFilter]);
  const selected = requests.find((request) => request.id === requestId);

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!canCreateContract) {
      setFormError("Vai trò hiện tại không có quyền tạo yêu cầu hợp đồng.");
      setAnnouncement("Vai trò hiện tại không có quyền tạo yêu cầu hợp đồng.");
      return;
    }
    const error = validateContractDraft(draft);
    if (error) {
      setFormError(error);
      setAnnouncement(error);
      return;
    }
    setFormError("");
    setSaving(true);
    try {
      const { id } = await operationRequest<{ id: string }>(contractsPath, "POST", { ...draft, contact });
      router.push(`/hop-dong/${encodeURIComponent(id)}`);
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : "Chưa lưu được yêu cầu.");
    } finally {
      setSaving(false);
    }
  }

  async function advanceRequest(request: ContractRequest) {
    if (!canTransitionContract) {
      setAnnouncement("Vai trò hiện tại không có quyền chuyển trạng thái hợp đồng.");
      return;
    }
    const nextStage = nextContractStage(request.status);
    if (!nextStage) return;
    try {
      await operationRequest(`${contractsPath}/${encodeURIComponent(request.id)}`, "PATCH", { action: "advance", status: request.status });
      setRecords((current) => current.map((item) => item.id === request.id ? { ...item, status: nextStage } : item));
      setAnnouncement(`Đã chuyển ${request.id} sang ${nextStage}.`);
    } catch (failure) {
      setAnnouncement(failure instanceof Error ? failure.message : "Chưa cập nhật được trạng thái.");
      await reload();
    }
  }

  async function saveContact(request: ContractRequest, contact: OperationsContact) {
    await operationRequest(`${contractsPath}/${encodeURIComponent(request.id)}`, "PATCH", { action: "contact", contact });
    setRecords((current) => current.map((item) => item.id === request.id ? { ...item, contact } : item));
  }

  function patchDraft(values: Partial<ContractDraft>) {
    setDraft((current) => ({ ...current, ...values }));
    setFormError("");
  }

  const nextStage = selected ? nextContractStage(selected.status) : null;
  if (loadError) return <div role="alert"><p>{loadError}</p><button type="button" onClick={() => void reload()}>Thử lại</button></div>;

  if (create || requestId) {
    return <div className={styles.module}>
      <p className="sr-only" aria-atomic="true" aria-live="polite">{announcement}</p>
      {create ? (
        <section className={styles.createPanel} id="tao-yeu-cau" aria-labelledby="create-request-title">
          <div className={styles.createHeading}><span>Phiếu yêu cầu mới</span><h2 id="create-request-title">Tạo yêu cầu báo giá</h2><p>Nhập đầy đủ thông tin hành trình để bộ phận điều phối khảo sát phương án xe.</p></div>
          <form onSubmit={submitRequest} aria-busy={saving}>
            <label className={styles.fullField}><span>Tên hành trình</span><input required minLength={8} maxLength={80} value={draft.title} onChange={(event) => patchDraft({ title: event.target.value })} /></label>
            <label><span>Loại đoàn</span><select value={draft.groupType} onChange={(event) => patchDraft({ groupType: event.target.value as CustomerGroupType })}><option>Doanh nghiệp</option><option>Đoàn thể</option><option>Nhóm khách</option></select></label>
            <label><span>Quy mô khách</span><input type="number" min={1} max={450} value={draft.passengerCount} onChange={(event) => patchDraft({ passengerCount: Number(event.target.value) })} /></label>
            <label><span>Loại xe</span><select value={draft.vehicleType} onChange={(event) => patchDraft({ vehicleType: event.target.value as VehicleOption })}><option>Xe 16 chỗ</option><option>Xe 29 chỗ</option><option>Xe 45 chỗ</option></select></label>
            <label><span>Số lượng xe</span><input type="number" min={1} max={10} value={draft.vehicleCount} onChange={(event) => patchDraft({ vehicleCount: Number(event.target.value) })} /></label>
            <label><span>Ngày bắt đầu</span><input required type="date" value={draft.startDate} onChange={(event) => patchDraft({ startDate: event.target.value })} /></label>
            <label><span>Ngày kết thúc</span><input required type="date" value={draft.endDate} onChange={(event) => patchDraft({ endDate: event.target.value })} /></label>
            <label><span>Điểm đón</span><select value={draft.pickup} onChange={(event) => patchDraft({ pickup: event.target.value })}>{PICKUP_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span>Điểm đến</span><select value={draft.destination} onChange={(event) => patchDraft({ destination: event.target.value })}>{DESTINATION_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <OperationsContactFields value={contact} onChange={setContact} />
            {formError ? <p className={styles.formError} role="alert">{formError}</p> : null}
            <div className={styles.estimate}><span>Giá dự kiến được tính sau khi tạo</span><strong>Cần duyệt trước khi gửi khách hàng</strong></div>
            <button className={styles.submitButton} disabled={!canCreateContract || saving} title={canCreateContract ? undefined : "Vai trò hiện tại không có quyền tạo yêu cầu hợp đồng."} type="submit">{saving ? "Đang lưu…" : "Tạo yêu cầu"}</button>
          </form>
        </section>
      ) : selected ? (
        <section className={styles.detail} aria-labelledby="request-detail-title" aria-live="polite">
          {selected ? <><div className={styles.detailHeading}><div><span>{selected.id}</span><h2 id="request-detail-title">{selected.title}</h2><p>{selected.groupType} · Tạo {selected.createdAt}</p></div><i data-status={selected.status}>{selected.status}</i></div><dl className={styles.detailGrid}><div><dt>Quy mô đoàn</dt><dd>{selected.passengerCount} khách</dd></div><div><dt>Phương án xe</dt><dd>{selected.vehicleCount} × {selected.vehicleType}</dd></div><div><dt>Thời gian</dt><dd>{formatContractDate(selected.startDate)} – {formatContractDate(selected.endDate)}</dd></div><div><dt>Phụ trách</dt><dd>{selected.owner}</dd></div><div><dt>Điểm đón</dt><dd>{selected.pickup}</dd></div><div><dt>Điểm đến</dt><dd>{selected.destination}</dd></div></dl><div className={styles.capacity}><div><span>Nhu cầu ghế</span><strong>{selected.passengerCount}/{vehicleCapacity(selected.vehicleType) * selected.vehicleCount}</strong></div><div className={styles.capacityBar} role="progressbar" aria-label="Tỷ lệ sử dụng ghế dự kiến" aria-valuemin={0} aria-valuemax={vehicleCapacity(selected.vehicleType) * selected.vehicleCount} aria-valuenow={selected.passengerCount}><span style={{ width: `${Math.min(100, (selected.passengerCount / (vehicleCapacity(selected.vehicleType) * selected.vehicleCount)) * 100)}%` }} /></div></div><div className={styles.gates}><h3>Kiểm soát trước báo giá</h3>{["Xác nhận quy mô và thời gian", "Kiểm tra khả dụng loại xe", "Ước tính hành trình và chi phí", "Kiểm tra chéo trước khi gửi"].map((item, index) => <div key={item}><span>{index + 1}</span><p><strong>{item}</strong><small>{index < CONTRACT_STAGES.indexOf(selected.status) ? "Đã hoàn tất" : "Chờ thực hiện"}</small></p></div>)}</div>{nextStage ? <button className={styles.advanceButton} disabled={!canTransitionContract} title={canTransitionContract ? undefined : "Vai trò hiện tại không có quyền chuyển trạng thái hợp đồng."} onClick={() => advanceRequest(selected)} type="button">Chuyển sang “{nextStage}”</button> : <div className={styles.confirmed}>Yêu cầu đã ở trạng thái đã xác nhận.</div>}</> : null}
        </section>
      ) : <p role="status">{loaded ? "Không tìm thấy yêu cầu thuê xe." : "Đang tải yêu cầu…"}</p>}
      {!create && selected && <section className={recordStyles.panel}><OperationsContactCard contact={selected.contact} onSave={(value) => saveContact(selected, value)} /></section>}
    </div>;
  }

  return (
    <div className={styles.module}>
      <p className="sr-only" aria-atomic="true" aria-live="polite">{announcement}</p>

      <section className={styles.metrics} aria-label="Tổng hợp quy trình hợp đồng">
        <article><span>Yêu cầu đang mở</span><strong>{String(requests.filter((item) => item.status !== "Đã xác nhận").length).padStart(2, "0")}</strong><small>toàn bộ quy trình</small></article>
        <article><span>Chờ lập báo giá</span><strong>{String(requests.filter((item) => item.status === "Chờ báo giá").length).padStart(2, "0")}</strong><small>cần hoàn thiện phương án</small></article>
        <article><span>Giá trị dự kiến</span><strong>{formatContractValue(requests.reduce((sum, item) => sum + item.estimatedValue, 0))}</strong><small>tổng yêu cầu đang theo dõi</small></article>
        <article><span>Tỷ lệ xác nhận</span><strong>68%</strong><small>30 ngày gần nhất</small></article>
      </section>

      <section className={styles.controlBar} aria-label="Tìm và lọc yêu cầu">
        <label><span>Tìm yêu cầu</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã, hành trình, nhóm phụ trách..." /></label>
        <label><span>Trạng thái</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as (typeof CONTRACT_FILTERS)[number])}>{CONTRACT_FILTERS.map((item) => <option key={item}>{item}</option>)}</select></label>
        <span>{visible.length} yêu cầu phù hợp</span>
      </section>

      <section className={recordStyles.panel} aria-labelledby="pipeline-title">
        <div className={recordStyles.panelHeader}><h2 id="pipeline-title">Yêu cầu thuê xe</h2></div>
        {visible.length > 0 ? <div className={recordStyles.tableWrap}><table className={recordStyles.table} aria-labelledby="pipeline-title">
          <thead><tr>{["Yêu cầu", "Phương án xe", "Trạng thái", "Giá dự kiến", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{visible.map((request) => <tr key={request.id}>
            <td><strong>{request.title}</strong><small>{request.id} · {request.groupType}</small><small className={recordStyles.mobileInfo}>{request.status} · {formatContractValue(request.estimatedValue)}</small></td>
            <td>{request.vehicleCount} × {request.vehicleType}<small>{request.passengerCount} khách</small></td>
            <td>{request.status}</td>
            <td>{formatContractValue(request.estimatedValue)}</td>
            <td><PortalPageLink href={`/hop-dong/${encodeURIComponent(request.id)}`} label={`Xem thêm yêu cầu ${request.id}`}>Xem thêm</PortalPageLink></td>
          </tr>)}</tbody>
        </table></div> : <p className={recordStyles.empty}>Không có yêu cầu phù hợp.</p>}
      </section>
    </div>
  );
}
