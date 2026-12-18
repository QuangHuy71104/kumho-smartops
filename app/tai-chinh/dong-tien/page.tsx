import { getStaffPool } from "../../../lib/server/db/staff-pool";
import { readFinance } from "../../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../../lib/supabase/server";
import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import FinanceDashboard from "../FinanceDashboard";

export const metadata: Metadata = { title: "Dòng tiền và chi phí" };

export default async function CashFlowPage() {
  await requireStaffPage("invoice:read");
  const data = await readFinance(getStaffPool());
  return <PortalRecordPage activePath="/tai-chinh" title="Dòng tiền và chi phí">
    <FinanceDashboard data={data} showAnalysis />
  </PortalRecordPage>;
}
