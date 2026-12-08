import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readTicketCatalog } from "../../lib/server/db/relational-workspace-state";
import { getCurrentAppUser } from "../../lib/supabase/server";
import PortalShell from "../_components/PortalShell";
import DashboardOverview from "../_components/dashboard/DashboardOverview";

export const metadata: Metadata = { title: "Bàn điều hành quản lý" };

export default async function ManagerDashboardPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const catalog = await readTicketCatalog().catch(() => null);
  return (
    <PortalShell activePath="/quan-tri" eyebrow="Quản lý vận hành" title="Tổng quan" subtitle="Theo dõi bán vé, điều phối và công việc trong ca.">
      <DashboardOverview catalog={catalog} />
    </PortalShell>
  );
}
