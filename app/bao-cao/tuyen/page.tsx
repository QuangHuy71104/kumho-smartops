import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import LivePassengerReport from "../LivePassengerReport";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Tuyến và khuyến nghị" };

export default async function RouteReportPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { ky } = await searchParams;
  return <PortalRecordPage activePath="/bao-cao" title="Tuyến và khuyến nghị">
    <LivePassengerReport view="routes" initialPeriod={ky} />
  </PortalRecordPage>;
}
