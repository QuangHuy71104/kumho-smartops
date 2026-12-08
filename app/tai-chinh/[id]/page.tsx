import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PortalRecordPage from "../../_components/PortalRecordPage";
import FinanceDashboard from "../FinanceDashboard";
import { invoices } from "../_lib/finance";

export const metadata: Metadata = { title: "Chi tiết hóa đơn" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!invoices.some((invoice) => invoice.id === id)) notFound();
  return <PortalRecordPage activePath="/tai-chinh" title="Chi tiết hóa đơn">
    <FinanceDashboard invoiceId={id} />
  </PortalRecordPage>;
}
