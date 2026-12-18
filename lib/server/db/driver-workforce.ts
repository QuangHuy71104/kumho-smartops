import { scopeStaff, getStaffPool, staffIdentity } from "./staff-pool.ts";
import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { operatingDate } from "../../../app/_lib/operating-time.ts";
import { availabilityOptions, shiftOptions, type Driver } from "../../../app/tai-xe/_lib/drivers.ts";
import { calculateDriverCompliance, COMPLIANCE_DOCUMENTS, DRIVER_DOCUMENT_STATES } from "../../../app/tai-xe/_lib/compliance.ts";
import { ATTENDANCE_STATES, DRIVER_ID, SHIFT_ID, localTimestamp, monthWindow, type DriverProfile, type WorkShift } from "../../../app/tai-xe/_lib/workforce.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { operationsContactInput } from "../http/operations-input.ts";
import { customerOrganization } from "./customer-identity.ts";
import { readDrivers } from "./relational-workspace-state.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

const documentStateInput = z.enum(DRIVER_DOCUMENT_STATES).optional();
const driverInput = operationsContactInput.extend({
  birthDate: z.iso.date().refine((date) => date >= "1900-01-01" && date <= operatingDate(), "Ngày sinh phải hợp lệ."),
  address: z.string().trim().min(5).max(300), homeBase: z.string().trim().min(2).max(160),
  licenseNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{5,32}$/u),
  licenseClass: z.string().trim().min(1).max(20), licenseDate: z.iso.date(),
  availability: z.enum(availabilityOptions), shift: z.enum(shiftOptions), shiftWindow: z.string().trim().max(40),
  licenseDocument: documentStateInput, healthDocument: documentStateInput, safetyDocument: documentStateInput,
});

const localTime = z.iso.datetime({ local: true, precision: -1 }).refine((value) => !value.endsWith("Z"));
const shiftInput = z.strictObject({
  driverId: z.string().regex(DRIVER_ID), shift: z.enum(shiftOptions),
  startsAt: localTime, endsAt: localTime, location: z.string().trim().min(2).max(160),
  duties: z.string().trim().min(2).max(250), note: z.string().trim().max(500),
});
const attendanceInput = z.strictObject({
  attendance: z.enum(ATTENDANCE_STATES),
  checkedInAt: z.union([localTime, z.literal("")]), checkedOutAt: z.union([localTime, z.literal("")]),
  attendanceNote: z.string().trim().max(500),
});

export async function listDrivers(): Promise<Driver[]> {
  return await readDrivers(getStaffPool()) as Driver[];
}

export async function listDriversWithCompliance(now = new Date()) {
  const month = monthWindow(operatingDate(now).slice(0, 7));
  const [drivers, shifts, { rows: licenses }] = await Promise.all([
    listDrivers(), listDriverShifts(month.first, month.until),
    getStaffPool().query<{ id: string; hasLicenseDetails: boolean; licenseDate: string }>(
      `SELECT id, coalesce(btrim(license_number), '') <> '' AND btrim(license_class) <> '' AS "hasLicenseDetails",
              license_expiry::text AS "licenseDate" FROM public.drivers WHERE organization_id = $1`, [customerOrganization],
    ),
  ]);
  const shiftsByDriver = Map.groupBy(shifts, ({ driverId }) => driverId);
  const driversById = new Map(drivers.map((driver) => [driver.id, driver]));
  return licenses.flatMap((license) => {
    const driver = driversById.get(license.id);
    if (!driver) return [];
    return [{ ...driver, score: calculateDriverCompliance({ ...license, documents: driver.documents }, shiftsByDriver.get(driver.id) ?? [], now) }];
  }).sort((first, second) => first.id.localeCompare(second.id));
}

export async function getDriverProfile(id: string): Promise<DriverProfile | null> {
  if (!DRIVER_ID.test(id)) return null;
  const pool = getStaffPool();
  const [{ rows: [personal] }, records] = await Promise.all([
    pool.query<Pick<DriverProfile,"phone"|"email"|"birthDate"|"address"|"licenseNumber"|"licenseDate">>(`SELECT coalesce(phone,'') AS phone, coalesce(email,'') AS email,
       coalesce(birth_date::text,'') AS "birthDate", coalesce(address,'') AS address,
       coalesce(license_number,'') AS "licenseNumber", license_expiry::text AS "licenseDate"
       FROM public.drivers WHERE id = $1 AND organization_id = $2`, [id, customerOrganization]),
    listDrivers(),
  ]);
  const driver = records.find((item) => item.id === id);
  return driver && personal ? { ...driver, ...personal } : null;
}

export async function saveDriverProfile(body: unknown, id?: string) {
  const data = driverInput.safeParse(body);
  if (!data.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra họ tên, số điện thoại, ngày sinh, địa chỉ và giấy phép lái xe.");
  if (id && !DRIVER_ID.test(id)) throw new ApplicationError("NOT_FOUND", "Không tìm thấy tài xế.");
  const target = id ?? "NVTX-" + randomBytes(5).toString("hex").toUpperCase();
  const d = data.data;
  const values = [target, customerOrganization, d.name, d.phone, d.email || null, d.birthDate, d.address,
    d.licenseNumber, d.licenseClass, d.licenseDate, d.homeBase, d.availability, d.shift, d.shiftWindow || "Theo điều phối"];
  const documents = COMPLIANCE_DOCUMENTS.flatMap(({ field, label, order }) =>
    d[field] ? [{ label, state: d[field], position: order }] : []);
  const actor=await staffIdentity();
  const client = await getWorkspacePool().connect();
  try {
    await client.query("BEGIN");
    await scopeStaff(client,actor);
    const result = id ? await client.query(`UPDATE public.drivers SET full_name=$3, phone=$4, email=$5, birth_date=$6, address=$7,
      license_number=$8, license_class=$9, license_expiry=$10, home_base=$11, availability=$12, shift=$13, shift_window=$14, updated_at=now()
      WHERE id=$1 AND organization_id=$2`, values)
      : await client.query(`INSERT INTO public.drivers (id, organization_id, full_name, phone, email, birth_date, address, license_number,
      license_class, license_expiry, home_base, availability, shift, shift_window, compliance_percent, hours_this_week, current_assignment)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,0,'Chưa phân công')`, values);
    if (!result.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy tài xế.");
    if (documents.length) await client.query(
      `INSERT INTO public.driver_documents (driver_id, document_name, verification_state, note, sort_order)
       SELECT $1, item.label, item.state, '', item.position
       FROM jsonb_to_recordset($2::jsonb) AS item(label varchar, state varchar, position smallint)
       ON CONFLICT (driver_id, document_name) DO UPDATE SET verification_state = EXCLUDED.verification_state, note = ''
       WHERE driver_documents.verification_state IS DISTINCT FROM EXCLUDED.verification_state`,
      [target, JSON.stringify(documents)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { constraint?: string }).constraint === "drivers_license_number_idx") {
      throw new ApplicationError("IDEMPOTENCY_CONFLICT", "Số giấy phép lái xe đã thuộc hồ sơ khác.");
    }
    throw error;
  } finally { client.release(); }
  return target;
}

const shiftSelect = `SELECT shifts.id, shifts.driver_id AS "driverId", driver.full_name AS "driverName", shifts.shift,
  shifts.starts_at AS "startsAt", shifts.ends_at AS "endsAt", shifts.location, shifts.duties, shifts.note, shifts.attendance,
  shifts.checked_in_at AS "checkedInAt", shifts.checked_out_at AS "checkedOutAt", shifts.attendance_note AS "attendanceNote",
  shifts.attendance_updated_at AS "attendanceUpdatedAt", shifts.updated_at::text AS version
  FROM public.driver_shifts shifts JOIN public.drivers driver ON driver.id = shifts.driver_id
  WHERE driver.organization_id = $1`;

type ShiftRow = Omit<WorkShift, "startsAt" | "endsAt" | "checkedInAt" | "checkedOutAt" | "attendanceUpdatedAt"> & {
  startsAt: Date; endsAt: Date; checkedInAt: Date | null; checkedOutAt: Date | null; attendanceUpdatedAt: Date | null;
};

function formatRow(row: ShiftRow): WorkShift {
  return { ...row, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(),
    checkedInAt: row.checkedInAt?.toISOString() ?? null, checkedOutAt: row.checkedOutAt?.toISOString() ?? null,
    attendanceUpdatedAt: row.attendanceUpdatedAt?.toISOString() ?? null };
}

export async function listDriverShifts(first: string, until: string, driverId?: string) {
  const { rows } = await getStaffPool().query<ShiftRow>(`${shiftSelect}
    AND shifts.ends_at > $2::timestamptz AND shifts.starts_at < $3::timestamptz AND ($4::text IS NULL OR driver.id = $4)
    ORDER BY shifts.starts_at, driver.full_name, shifts.id`, [customerOrganization, first + "T00:00:00+07:00", until + "T00:00:00+07:00", driverId ?? null]);
  return rows.map(formatRow);
}

export async function getDriverShift(id: string) {
  if (!SHIFT_ID.test(id)) return null;
  const { rows: [row] } = await getStaffPool().query<ShiftRow>(`${shiftSelect} AND shifts.id = $2`, [customerOrganization, id]);
  return row ? formatRow(row) : null;
}

export async function saveDriverShift(body: unknown, id?: string, version?: string) {
  const input = shiftInput.safeParse(body);
  if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Chọn tài xế, nhập giờ bắt đầu, giờ kết thúc, nơi làm và nhiệm vụ.");
  const d = input.data;
  const startsAt = localTimestamp(d.startsAt);
  const endsAt = localTimestamp(d.endsAt);
  const duration = Date.parse(endsAt) - Date.parse(startsAt);
  if (duration <= 0 || duration > 86_400_000) throw new ApplicationError("VALIDATION_FAILED", "Giờ kết thúc phải sau giờ bắt đầu và ca tối đa 24 giờ.");
  const target = id ?? "CL-" + randomBytes(8).toString("hex").toUpperCase();
  const pool = getStaffPool();
  const args = [target, d.driverId, d.shift, startsAt, endsAt, d.location, d.duties, d.note, customerOrganization];
  try {
    const result = id
      ? await pool.query(`UPDATE public.driver_shifts shifts SET driver_id=$2::varchar, shift=$3, starts_at=$4, ends_at=$5,
           location=$6, duties=$7, note=$8, updated_at=now()
         WHERE shifts.id=$1 AND shifts.updated_at=$10::timestamptz AND (shifts.attendance='pending' OR shifts.driver_id=$2::varchar)
         AND EXISTS (SELECT 1 FROM public.drivers driver WHERE driver.id=$2::varchar AND driver.organization_id=$9)`, [...args, version])
      : await pool.query(`INSERT INTO public.driver_shifts (id,driver_id,shift,starts_at,ends_at,location,duties,note)
         SELECT $1,driver.id,$3,$4,$5,$6,$7,$8 FROM public.drivers driver WHERE driver.id=$2::varchar AND driver.organization_id=$9`, args);
    if (!result.rowCount) throw new ApplicationError("INVALID_TRANSITION", id
      ? "Ca vừa thay đổi hoặc đã có chấm công. Hãy tải lại và kiểm tra tài xế được phân công."
      : "Không tìm thấy tài xế để phân ca.");
  } catch (error) {
    if ((error as { code?: string }).code === "23P01") throw new ApplicationError("IDEMPOTENCY_CONFLICT", "Tài xế đã có ca trùng giờ.");
    throw error;
  }
  return target;
}

export async function recordDriverAttendance(id: string, version: string, managerId: string, body: unknown) {
  const shift = await getDriverShift(id);
  if (!shift) throw new ApplicationError("NOT_FOUND", "Không tìm thấy ca làm.");
  const parsed = attendanceInput.safeParse(body);
  if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra trạng thái và giờ chấm công.");
  const { attendance, checkedInAt, checkedOutAt, attendanceNote } = parsed.data;
  const checkIn = attendance === "present" && checkedInAt ? localTimestamp(checkedInAt) : null;
  const checkOut = attendance === "present" && checkedOutAt ? localTimestamp(checkedOutAt) : null;
  const now = Date.now();
  if (attendance === "present" && (!checkIn || Date.parse(checkIn) > now ||
    Math.abs(Date.parse(checkIn) - Date.parse(shift.startsAt)) >= 86_400_000 ||
    checkOut && (Date.parse(checkOut) > now || Date.parse(checkOut) <= Date.parse(checkIn) || Date.parse(checkOut) - Date.parse(checkIn) > 86_400_000))) {
    throw new ApplicationError("VALIDATION_FAILED", "Giờ vào phải gần ca đã chọn. Giờ ra sau giờ vào và giờ chấm công không được ở tương lai.");
  }
  if (attendance === "absent" && Date.parse(shift.endsAt) > now) throw new ApplicationError("INVALID_TRANSITION", "Chỉ ghi vắng sau khi ca kết thúc.");
  const result = await getStaffPool().query(`UPDATE public.driver_shifts SET attendance=$2, checked_in_at=$3, checked_out_at=$4,
    attendance_note=$5, attendance_by=$6, attendance_updated_at=now(), updated_at=now() WHERE id=$1 AND updated_at=$7::timestamptz`,
  [id, attendance, checkIn, checkOut, attendanceNote, managerId, version]);
  if (!result.rowCount) throw new ApplicationError("VERSION_MISMATCH", "Ca vừa thay đổi. Hãy tải lại trước khi lưu.");
}
