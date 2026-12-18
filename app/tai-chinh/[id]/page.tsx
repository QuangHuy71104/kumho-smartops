import { getStaffPool } from "../../../lib/server/db/staff-pool";
import { readFinance } from "../../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../../lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PortalRecordPage from "../../_components/PortalRecordPage";
import FinanceDashboard from "../FinanceDashboard";

export const metadata: Metadata = { title: "Chi tiết hóa đơn" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("invoice:read");
  const data = await readFinance(getStaffPool());
  const { id } = await params;
  if (!data.invoices.some((invoice) => invoice.id === id)) notFound();
  return <PortalRecordPage activePath="/tai-chinh" title="Chi tiết hóa đơn">
    <FinanceDashboard data={data} invoiceId={id} />
  </PortalRecordPage>;
}
