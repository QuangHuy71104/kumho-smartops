import { getStaffPool } from "../../../lib/server/db/staff-pool";
import { readFinance } from "../../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../../lib/supabase/server";
import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { readTicketSales } from "../../../lib/server/db/passenger-report";
import { SalesSummary } from "../../bao-cao/TicketSales";
import FinanceDashboard from "../FinanceDashboard";

export const metadata: Metadata = { title: "Dòng tiền và chi phí" };

export default async function CashFlowPage() {
  await requireStaffPage("invoice:read");
  const [data, sales] = await Promise.all([readFinance(getStaffPool()), readTicketSales(7)]);
  return <PortalRecordPage activePath="/tai-chinh" title="Dòng tiền và chi phí">
    <FinanceDashboard data={data} showAnalysis />
    {sales.unavailable ? <p role="alert">Chưa tải được giao dịch VNPay Sandbox.</p> : sales.includeOnline && <>
      <h2>Vé đặt qua VNPay Sandbox · 7 ngày qua</h2>
      <SalesSummary sandbox rows={sales.rows.filter(row => row.sandbox)} />
    </>}
  </PortalRecordPage>;
}
