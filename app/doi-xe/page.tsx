import { getStaffPool } from "../../lib/server/db/staff-pool";
import { readFleet } from "../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../lib/supabase/server";
import PortalPageLink from "../../app/_components/PortalPageLink";
import type { Metadata } from "next";
import PortalShell from "../_components/PortalShell";
import FleetDashboard from "./_components/FleetDashboard";

export const metadata: Metadata = {
  title: "Quản lý đội xe",
  description: "Bảng điều hành phương tiện, trạng thái khai thác và kế hoạch bảo dưỡng đội xe.",
};

export default async function FleetPage() {
  await requireStaffPage("vehicle:read");
  const fleet = await readFleet(getStaffPool());
  return (
    <PortalShell
      activePath="/doi-xe" headerActions={<PortalPageLink href="/doi-xe/cap-nhat" primary>Thêm phương tiện</PortalPageLink>}
      eyebrow="Điều hành phương tiện"
      title="Quản lý đội xe"
      subtitle="Sẵn sàng · Khai thác · Bảo dưỡng"
    >
      <FleetDashboard liveVehicles={fleet} />
    </PortalShell>
  );
}
