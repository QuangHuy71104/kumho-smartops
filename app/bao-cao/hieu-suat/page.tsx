import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import ReportsDashboard from "../ReportsDashboard";

export const metadata: Metadata = { title: "Xu hướng và dịch vụ" };

export default async function PerformanceReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Xu hướng và dịch vụ">
    <ReportsDashboard view="performance" initialPeriod={ky} />
  </PortalRecordPage>;
}
