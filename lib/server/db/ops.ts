import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PoolClient } from "pg";
import { bookingTransaction } from "./passenger-bookings.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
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
  if (!input.success) redirect(path + sep + "loi=1");
  try {
    await bookingTransaction(async (db) => {
      await db.query("SELECT set_config('ksops.actor',$1,true)", [actor.id]);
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
    await getWorkspacePool().query<{ id: string; name: string }>(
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
