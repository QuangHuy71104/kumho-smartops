import type { Metadata } from "next";
import PortalShell from "../_components/PortalShell";
import DashboardOverview from "../_components/dashboard/DashboardOverview";

export const metadata: Metadata = { title: "Bàn điều hành quản lý" };

export default function ManagerDashboardPage() {
  return (
    <PortalShell activePath="/quan-tri" eyebrow="Quản lý vận hành" title="Bàn điều hành" subtitle="Theo dõi bán vé, điều phối và công việc trong ca.">
      <DashboardOverview />
    </PortalShell>
  );
}
