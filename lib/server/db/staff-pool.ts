import "server-only";
import { practiceSelected } from "./practice.ts";
import type { PoolClient, QueryResultRow } from "pg";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
import { isStaffRole } from "../../staff-access.ts";

// Recheck the authenticated account on the transaction's own connection.
// SET LOCAL is cleared by both COMMIT and ROLLBACK, including on pooled connections.
export async function staffIdentity() {
  const { getCurrentAppUser } = await import("../../supabase/server.ts");
  const user = await getCurrentAppUser();
  if (!user || !isStaffRole(user.role)) throw new ApplicationError("FORBIDDEN", "Cần tài khoản nhân viên.");
  return user;
}

export async function scopeStaff(client: PoolClient, user: { id: string; role: string }) {
  const {
    rows: [profile],
  } = await client.query(
    `SELECT p.role,b.id AS branch
    FROM public.app_user_profiles p LEFT JOIN public.staff_members m ON m.user_id=p.auth_user_id AND m.enabled
    LEFT JOIN public.branches b ON b.id=m.branch_id AND b.status='active'
    WHERE p.auth_user_id=$1 AND p.identity_provider='email' AND p.role=$2`,
    [user.id, user.role],
  );
  if (!profile || (profile.role !== "manager" && !profile.branch))
    throw new ApplicationError("FORBIDDEN", "Cần quản lý tổng gán chi nhánh đang hoạt động.");
  await client.query("SELECT set_config('ksops.actor',$1,true),set_config('ksops.branch',$2,true)", [
    user.id,
    profile.role === "manager" ? "" : profile.branch,
  ]);
  if (profile.role !== "manager") await client.query("SET LOCAL ROLE ksops_branch");
}

export function getStaffPool() {
  return {
    async query<T extends QueryResultRow = QueryResultRow>(text: string, params?: readonly unknown[]) {
      const user = await staffIdentity();
      const preview = user.role === "manager" && await practiceSelected();
      const client = await getWorkspacePool().connect();
      try {
        await client.query(preview ? "BEGIN READ ONLY" : "BEGIN");
        await scopeStaff(client, user);
        // Keep authentication on public. Route only application SQL, never parameter values.
        if (preview) {
          await client.query("SET LOCAL search_path TO ksops_practice,pg_catalog");
          text = text.replaceAll("public.driver_schedules", "ksops_practice.upcoming_driver_duties")
            .replaceAll("public.", "ksops_practice.");
        }
        const result = await client.query<T>(text, params ? [...params] : undefined);
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
