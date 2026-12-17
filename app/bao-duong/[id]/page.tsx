import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readMaintenance } from "../../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../../lib/supabase/server";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { operatingDate } from "../../_lib/operating-time";
import { MaintenanceDetails } from "../_components/MaintenanceDashboard";

export const metadata: Metadata = { title: "Chi tiết lệnh bảo dưỡng" };

export default async function MaintenanceOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("maintenance:read");
  const snapshot = await readMaintenance().catch(() => null);
  const { id } = await params;
  const order = snapshot?.workOrders.find((item) => item.id === id);
  if (snapshot && !order) notFound();

  return <PortalRecordPage activePath="/bao-duong" title="Chi tiết lệnh bảo dưỡng">
    {snapshot && order ? <MaintenanceDetails selectedOrder={order} workOrders={snapshot.workOrders} today={operatingDate()} /> : <p role="status">Chưa tải được dữ liệu bảo dưỡng. Vui lòng tải lại trang.</p>}
  </PortalRecordPage>;
}
