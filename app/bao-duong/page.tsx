import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readMaintenance } from "../../lib/server/db/relational-workspace-state";
import { getCurrentAppUser } from "../../lib/supabase/server";
import PortalShell from "../_components/PortalShell";
import PortalPageLink from "../_components/PortalPageLink";
import MaintenanceDashboard from "./_components/MaintenanceDashboard";

export const metadata: Metadata = {
  title: "Bảo dưỡng đội xe",
  description: "Lịch bảo dưỡng, cảnh báo quãng đường và lệnh công việc kỹ thuật của đội xe.",
};

export default async function MaintenancePage() {
  const user = await getCurrentAppUser();
  if (user?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const snapshot = await readMaintenance().catch(() => null);

  return (
    <PortalShell
      activePath="/bao-duong"
      eyebrow="Điều hành kỹ thuật"
      title="Bảo dưỡng đội xe"
      subtitle="Danh sách lệnh bảo dưỡng và tiến độ."
      headerActions={<PortalPageLink href="/bao-duong/lich-xuong">Lịch xưởng và cảnh báo</PortalPageLink>}
    >
      {snapshot ? <MaintenanceDashboard workOrders={snapshot.workOrders} />
        : <p role="status">Chưa tải được dữ liệu bảo dưỡng. Vui lòng tải lại trang.</p>}
    </PortalShell>
  );
}
