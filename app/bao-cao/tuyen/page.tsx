import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import ReportsDashboard from "../ReportsDashboard";

export const metadata: Metadata = { title: "Tuyến và khuyến nghị" };

export default async function RouteReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Tuyến và khuyến nghị">
    <ReportsDashboard view="routes" initialPeriod={ky} />
  </PortalRecordPage>;
}
