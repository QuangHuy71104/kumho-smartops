import { getStaffPool } from "../../../lib/server/db/staff-pool";
import { requireStaffPage } from "../../../lib/supabase/server";
type Resource = { id: string; label: string; branch: string; expiry?: string };
export async function dispatchResources() {
  await requireStaffPage("dispatch:read");
  const db = getStaffPool();
  const [vehicles, drivers] = await Promise.all([
    db.query<Resource>(`SELECT id,id||' · '||capacity_label AS label,branch_id AS branch FROM public.vehicles
 WHERE branch_id IS NOT NULL AND retired_at IS NULL AND operational_status='Sẵn sàng' ORDER BY id`),
    db.query<Resource>(`SELECT id,full_name||' · '||id AS label,branch_id AS branch,license_expiry::text AS expiry FROM public.drivers
 WHERE branch_id IS NOT NULL AND availability='Sẵn sàng' ORDER BY full_name,id`),
  ]);
  return { vehicles: vehicles.rows, drivers: drivers.rows };
}
