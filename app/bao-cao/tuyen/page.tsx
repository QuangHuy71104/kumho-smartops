import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import LivePassengerReport from "../LivePassengerReport";
import { requireStaffPage } from "../../../lib/supabase/server";

export const metadata: Metadata = { title: "Tuyến và khuyến nghị" };

export default async function RouteReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  await requireStaffPage("report:read");
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Tuyến và khuyến nghị">
    <LivePassengerReport view="routes" initialPeriod={ky} />
  </PortalRecordPage>;
}
