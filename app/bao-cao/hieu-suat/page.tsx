import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import LivePassengerReport from "../LivePassengerReport";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Xu hướng và dịch vụ" };

export default async function PerformanceReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Xu hướng và dịch vụ">
    <LivePassengerReport view="performance" initialPeriod={ky} />
  </PortalRecordPage>;
}
