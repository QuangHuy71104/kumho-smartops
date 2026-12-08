import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readMaintenance } from "../../../lib/server/db/relational-workspace-state";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { MaintenanceSchedule } from "../_components/MaintenanceDashboard";

export const metadata: Metadata = { title: "Lịch xưởng và cảnh báo" };

export default async function WorkshopSchedulePage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const snapshot = await readMaintenance().catch(() => null);

  return <PortalRecordPage activePath="/bao-duong" title="Lịch xưởng và cảnh báo">
    {snapshot ? <MaintenanceSchedule snapshot={snapshot} /> : <p role="status">Chưa tải được dữ liệu bảo dưỡng. Vui lòng tải lại trang.</p>}
  </PortalRecordPage>;
}
