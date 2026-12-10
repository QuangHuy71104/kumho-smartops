import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listDriversWithCompliance } from "../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../lib/supabase/server";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import DriversDashboard from "./_components/DriversDashboard";

export const metadata: Metadata = {
  title: "Điều hành tài xế",
  description: "Lịch ca, khả năng sẵn sàng và hồ sơ tuân thủ của đội ngũ tài xế.",
};

export default async function DriversPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const drivers = await listDriversWithCompliance();
  return (
    <PortalShell
      activePath="/tai-xe"
      eyebrow="Nguồn lực vận hành"
      title="Điều hành tài xế"
      subtitle="Tra cứu danh sách và hồ sơ tài xế."
      headerActions={<div><PortalPageLink href="/tai-xe/ca-lam">Xem ca làm</PortalPageLink>{" "}<PortalPageLink href="/tai-xe/them" primary>+ Thêm tài xế</PortalPageLink></div>}
    >
      <DriversDashboard drivers={drivers} />
    </PortalShell>
  );
}
