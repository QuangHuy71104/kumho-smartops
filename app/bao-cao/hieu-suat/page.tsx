import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import LivePassengerReport from "../LivePassengerReport";
import { requireStaffPage } from "../../../lib/supabase/server";

export const metadata: Metadata = { title: "Xu hướng và dịch vụ" };

export default async function PerformanceReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  await requireStaffPage("report:read");
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Xu hướng và dịch vụ">
    <LivePassengerReport view="performance" initialPeriod={ky} />
  </PortalRecordPage>;
}
