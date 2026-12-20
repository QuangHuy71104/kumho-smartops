import "server-only";
import { getStaffPool } from "./staff-pool.ts";

import { z } from "zod";
import { STAFF_ROLES, type AppUserRole } from "../../staff-access.ts";
import { requireManager } from "../../supabase/server.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

type StaffAccount = { id: string; email: string; name: string; role: AppUserRole };
type RoleChange = { id: string; actor: string | null; target: string | null; before: AppUserRole; after: AppUserRole; at: Date };

export async function staffDirectory() {
  const manager = await requireManager("staff:manage");
  const pool = getStaffPool();
  const [accounts, history] = await Promise.all([
    pool.query<StaffAccount>(`
      SELECT auth_user_id AS id, email, display_name AS name, role
        FROM public.app_user_profiles
       WHERE identity_provider = 'email' AND email <> ''
       ORDER BY lower(display_name), lower(email)`),
    pool.query<RoleChange>(`
      SELECT h.id, a.email AS actor, t.email AS target, h.old_role AS before, h.new_role AS after, h.changed_at AS at
        FROM public.staff_role_changes h
        LEFT JOIN public.app_user_profiles a ON a.auth_user_id = h.actor_id
        LEFT JOIN public.app_user_profiles t ON t.auth_user_id = h.target_id
       ORDER BY h.id DESC LIMIT 20`),
  ]);
  return { actor: manager.id, accounts: accounts.rows, history: history.rows };
}

const role = z.enum(["customer", ...STAFF_ROLES]);
const change = z.object({ target: z.uuid(), email: z.string().min(1).max(320), previous: role, next: role });

export async function changeStaffRole(fields: FormData) {
  const actor = await requireManager("staff:manage");
  const parsed = change.safeParse(Object.fromEntries(fields));
  if (!parsed.success) return false;
  const { target, email, previous, next } = parsed.data;
  if (target === actor.id || previous === next) return false;

  // Lock both rows in a consistent order. Concurrent managers cannot revoke each other
  // or overwrite a role changed since the form was opened. Log in the same statement.
  const result = await getWorkspacePool().query(`
    WITH locked AS MATERIALIZED (
      SELECT auth_user_id, role, email, identity_provider
        FROM public.app_user_profiles
       WHERE auth_user_id IN ($1, $2)
       ORDER BY auth_user_id FOR UPDATE
    ), changed AS (
      UPDATE public.app_user_profiles p SET role = $4, updated_at = now()
        FROM locked t, locked a
       WHERE a.auth_user_id = $1 AND a.role = 'manager'
         AND t.auth_user_id = $2 AND t.role = $3 AND t.identity_provider = 'email' AND t.email = $5
         AND p.auth_user_id = t.auth_user_id AND a.auth_user_id <> t.auth_user_id
       RETURNING p.auth_user_id
    )
    INSERT INTO public.staff_role_changes (actor_id, target_id, old_role, new_role)
    SELECT $1, auth_user_id, $3, $4 FROM changed`, [actor.id, target, previous, next, email]);
  return result.rowCount === 1;
}
