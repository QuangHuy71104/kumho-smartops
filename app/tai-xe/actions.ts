"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveDriverProfile, saveDriverShift, recordDriverAttendance } from "../../lib/server/db/driver-workforce";
import { requireManager } from "../../lib/supabase/server";
import { isApplicationError } from "../../modules/shared/application/errors";
import { SHIFT_ID } from "./_lib/workforce";
import { COMPLIANCE_DOCUMENTS } from "./_lib/compliance";

function fields(form: FormData, names: string[]) {
  return Object.fromEntries(names.map((name) => [name, form.get(name) ?? ""]));
}

function issue(error: unknown) {
  return isApplicationError(error) ? error.message : "Chưa lưu được dữ liệu. Vui lòng thử lại.";
}

function version(form: FormData, id: string) {
  const value = form.get("version");
  return SHIFT_ID.test(id) && typeof value === "string" && value.length < 80 && Number.isFinite(Date.parse(value)) ? value : null;
}

export async function saveDriverAction(id: string, _previous: string | null, form: FormData) {
  let target: string;
  try {
    await requireManager("driver:manage");
    const profile = fields(form, ["name", "phone", "email", "birthDate", "address", "licenseNumber",
      "licenseClass", "licenseDate", "homeBase", "availability", "shift", "shiftWindow"]);
    const documents = Object.fromEntries(COMPLIANCE_DOCUMENTS.map(({ field }) => [field, form.get(field) ?? undefined]));
    target = await saveDriverProfile({ ...profile, ...documents }, id || undefined);
  } catch (error) { return issue(error); }
  revalidatePath("/tai-xe");
  revalidatePath(`/tai-xe/${target}`);
  redirect(`/tai-xe/${target}`);
}

export async function saveShiftAction(id: string, _previous: string | null, form: FormData) {
  let target: string;
  try {
    await requireManager("driver:manage");
    const revision = id ? version(form, id) : undefined;
    if (id && !revision) return "Ca làm đã thay đổi. Vui lòng tải lại trang.";
    target = await saveDriverShift(fields(form, ["driverId", "shift", "startsAt", "endsAt", "location", "duties", "note"]), id || undefined, revision ?? undefined);
  } catch (error) { return issue(error); }
  revalidatePath("/tai-xe");
  revalidatePath("/tai-xe/ca-lam");
  revalidatePath("/tai-xe/[id]", "page");
  redirect(`/tai-xe/ca-lam/${target}`);
}

export async function saveAttendanceAction(id: string, _previous: string | null, form: FormData) {
  try {
    const manager = await requireManager("driver:manage");
    const revision = version(form, id);
    if (!revision) return "Ca làm đã thay đổi. Vui lòng tải lại trang.";
    await recordDriverAttendance(id, revision, manager.id, fields(form, ["attendance", "checkedInAt", "checkedOutAt", "attendanceNote"]));
  } catch (error) { return issue(error); }
  revalidatePath("/tai-xe");
  revalidatePath("/tai-xe/ca-lam");
  revalidatePath("/tai-xe/[id]", "page");
  revalidatePath(`/tai-xe/ca-lam/${id}`);
  return null;
}
