import { scopeStaff, getStaffPool } from "./staff-pool.ts";
import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PoolClient } from "pg";
import { bookingTransaction } from "./passenger-bookings.ts";
import { requireManager } from "../../supabase/server.ts";
import type { StaffPermission, AppUserRole } from "../../staff-access.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";

export { text, demand, money, id } from "./operation-input.ts";

export async function runOperation<T>(
  permission: StaffPermission,
  path: string,
  schema: z.ZodType<T>,
  form: FormData,
  mutate: (db: PoolClient, data: T, actor: { id: string; role: AppUserRole }) => Promise<void>,
) {
  const actor = await requireManager(permission);
  const input = schema.safeParse(Object.fromEntries(form));
  const sep = path.includes("?") ? "&" : "?";
  if (!input.success) {
    const labels: Record<string, string> = {
      branch: "Chi nhánh",
      vehicle: "Xe",
      driver: "Tài xế",
      shift: "Ca làm",
      amount: "Số tiền",
      phone: "Số điện thoại",
      email: "Email",
      arrival: "Giờ đến",
      km: "Số km",
      note: "Ghi chú",
      reason: "Lý do",
      receipt: "Chứng từ",
      fare: "Giá vé",
      confirmed: "Xác nhận thông tin",
      trip: "Chuyến xe",
      address: "Địa chỉ",
      name: "Họ tên",
      pickup: "Giờ đón",
      senderPhone: "Điện thoại người gửi",
      recipientPhone: "Điện thoại người nhận",
    };
    const issue = input.error.issues[0];
    const field = labels[String(issue.path[0])];
    const message = field
      ? "Kiểm tra lại mục " + field + (issue.code === "too_big" ? " (tối đa " + String(issue.maximum) + ")." : ".")
      : "1";
    redirect(path + sep + "loi=" + encodeURIComponent(message));
  }
  try {
    await bookingTransaction(async (db) => {
      await scopeStaff(db, actor);
      await mutate(db, input.data, actor);
    });
  } catch (error) {
    const message =
      error instanceof ApplicationError && error.code !== "IDEMPOTENCY_CONFLICT"
        ? error.message
        : "Không lưu được. Kiểm tra dữ liệu trùng hoặc trạng thái đã thay đổi.";
    redirect(path + sep + "loi=" + encodeURIComponent(message));
  }
  revalidatePath(path.split("?")[0]);
  redirect(path + sep + "luu=1");
}

export async function branches(actor?: { id: string; role: AppUserRole }) {
  return (
    await getStaffPool().query<{ id: string; name: string }>(
      `SELECT id,name FROM public.branches
    WHERE status='active' AND organization_id='KSO-TRANSPORT'
    AND ($1::uuid IS NULL OR id=(SELECT branch_id FROM public.staff_members WHERE user_id=$1 AND enabled))
    ORDER BY name`,
      [actor?.role === "dispatcher" ? actor.id : null],
    )
  ).rows;
}
export const localTime = (time: Date) =>
  time.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
