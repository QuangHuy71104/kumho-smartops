import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { operatingClock, operatingDate } from "../../../app/_lib/operating-time.ts";
import { CARGO_TYPES, createDemoOrder, getNextOrderStatus, ORDER_STATUSES, SERVICE_TYPES } from "../../../app/don-hang/_lib/orders.ts";
import { CONTRACT_STAGES, estimateContractValue, formatContractDate, nextContractStage, validateContractDraft } from "../../../app/hop-dong/_lib/contract-data.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { operationsContactInput } from "../http/operations-input.ts";
import { customerOrganization } from "./customer-identity.ts";
import { readRelationalWorkspaceState } from "./relational-workspace-state.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

export type OperationsKind = "orders" | "contracts";

export function operationsKind(value: string): OperationsKind {
  if (value !== "orders" && value !== "contracts") throw new ApplicationError("NOT_FOUND", "Không tìm thấy phân hệ.");
  return value;
}

const orderInput = z.strictObject({
  customerAlias: z.string().trim().min(2).max(80), service: z.enum(SERVICE_TYPES), cargo: z.enum(CARGO_TYPES),
  origin: z.string().trim().min(2).max(80), destination: z.string().trim().min(2).max(80),
  pickupWindow: z.iso.datetime({ local: true, precision: -1 }).refine((value) => !value.endsWith("Z")),
  packageCount: z.number().int().min(1).max(9999), weightKg: z.number().min(0.1).max(50_000),
  note: z.string().trim().max(300), contact: operationsContactInput,
}).refine(({ origin, destination }) => origin.toLocaleLowerCase("vi") !== destination.toLocaleLowerCase("vi"),
  "Điểm đi và điểm đến cần khác nhau.");

const contractInput = z.strictObject({
  title: z.string().trim().min(8).max(80), groupType: z.enum(["Doanh nghiệp", "Đoàn thể", "Nhóm khách"]),
  passengerCount: z.number().int().min(1).max(450), vehicleType: z.enum(["Xe 16 chỗ", "Xe 29 chỗ", "Xe 45 chỗ"]),
  vehicleCount: z.number().int().min(1).max(10), startDate: z.iso.date(), endDate: z.iso.date(),
  pickup: z.string().trim().min(2).max(160), destination: z.string().trim().min(2).max(160),
  contact: operationsContactInput,
});

function createValues<T>(schema: z.ZodType<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const message = issue?.path[0] === "contact" || issue?.code === "custom" ? issue.message : "Kiểm tra lại thông tin và ngày giờ trước khi lưu.";
    throw new ApplicationError("VALIDATION_FAILED", message);
  }
  return result.data;
}

export async function listOperationalRecords(kind: OperationsKind) {
  if (kind === "orders") return readRelationalWorkspaceState("orders");
  const [operator, catalog] = await Promise.all([readRelationalWorkspaceState("contracts"), readRelationalWorkspaceState("contract-catalog")]);
  return [...operator as unknown[], ...catalog as unknown[]];
}

export async function createOperationalRecord(kind: OperationsKind, body: unknown) {
  const pool = getWorkspacePool();
  const now = new Date();
  const today = operatingDate(now);
  const sequence = randomBytes(6).toString("hex").toUpperCase();
  if (kind === "orders") {
    const input = createValues(orderInput, body);
    const [date, clock] = input.pickupWindow.split("T");
    const order = createDemoOrder({ ...input, pickupWindow: `${formatContractDate(date)} · ${clock}` }, now);
    const id = `DH-${today.slice(2).replaceAll("-", "")}-${sequence}`;
    const slaDuration = Date.parse(order.slaDeadline) - now.getTime();
    const pickup = Date.parse(input.pickupWindow + ":00+07:00");
    const deadline = new Date(Math.max(pickup, now.getTime()) + slaDuration).toISOString();
    await pool.query(`INSERT INTO public.transport_orders
      (id, organization_id, customer_id, customer_name, service_type, cargo_type, origin, destination,
       distance_label, created_at, pickup_window, sla_deadline, sla_state, status, package_count, weight_kg, assignee, note, record_source, contact)
      VALUES ($1,$2,(SELECT customer_id FROM public.customer_phone_numbers WHERE phone = $3),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'operator',$19)`,
    [id, customerOrganization, input.contact.phone, order.customerAlias, order.service, order.cargo, order.origin, order.destination,
      order.distanceLabel, order.createdAt, order.pickupWindow, deadline, order.slaState, order.status, order.packageCount, order.weightKg,
      order.assigneeAlias, order.note, input.contact]);
    return id;
  }
  const draft = createValues(contractInput, body);
  const error = validateContractDraft(draft);
  if (error) throw new ApplicationError("VALIDATION_FAILED", error);
  const id = `HĐ-${today.slice(2, 4)}-${sequence}`;
  await pool.query(`INSERT INTO public.contract_requests
    (id,title,customer_group_type,passenger_count,vehicle_type,vehicle_count,start_date,end_date,pickup_point,destination,
      status,account_owner,estimated_value,created_label,record_source,contact)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Mới tiếp nhận','Chưa phân công',$11,$12,'operator',$13)`,
  [id, draft.title, draft.groupType, draft.passengerCount, draft.vehicleType, draft.vehicleCount, draft.startDate, draft.endDate,
    draft.pickup, draft.destination, estimateContractValue(draft), `${formatContractDate(today)} · ${operatingClock(now)}`, draft.contact]);
  return id;
}

const updateInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("contact"), contact: operationsContactInput }),
  z.strictObject({ action: z.literal("advance"), status: z.string().max(28) }),
]);

export async function updateOperationalRecord(kind: OperationsKind, id: string, body: unknown) {
  const table = kind === "orders" ? "transport_orders" : "contract_requests";
  if (!(kind === "orders" ? /^DH-[A-Z0-9-]{4,29}$/u : /^HĐ-[A-Z0-9-]{4,29}$/u).test(id)) {
    throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ vận hành.");
  }
  const input = createValues(updateInput, body);
  const pool = getWorkspacePool();
  if (input.action === "contact") {
    const result = await pool.query(`UPDATE public.${table} SET contact = $2, updated_at = now() WHERE id = $1`, [id, input.contact]);
    if (!result.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ vận hành.");
    return;
  }
  const oldStatus = kind === "orders" ? z.enum(ORDER_STATUSES).safeParse(input.status) : z.enum(CONTRACT_STAGES).safeParse(input.status);
  if (!oldStatus.success) throw new ApplicationError("VALIDATION_FAILED", "Trạng thái không hợp lệ.");
  const next = kind === "orders" ? getNextOrderStatus(z.enum(ORDER_STATUSES).parse(input.status))
    : nextContractStage(z.enum(CONTRACT_STAGES).parse(input.status));
  if (!next) throw new ApplicationError("INVALID_TRANSITION", "Hồ sơ đã ở trạng thái cuối.");
  const result = await pool.query(`UPDATE public.${table} SET status = $3, updated_at = now() WHERE id = $1 AND status = $2`, [id, input.status, next]);
  if (!result.rowCount) throw new ApplicationError("VERSION_MISMATCH", "Hồ sơ vừa được cập nhật. Hãy tải lại trước khi tiếp tục.");
}
