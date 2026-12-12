import type { Metadata } from "next";
import PortalShell from "../_components/PortalShell";
import LivePassengerReport from "./LivePassengerReport";
import { getCurrentAppUser } from "../../lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Báo cáo vận tải",
  description: "Phân tích doanh thu, hiệu suất đội xe, đúng giờ và trải nghiệm khách hàng bằng dữ liệu vận hành.",
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { ky } = await searchParams;
  return (
    <PortalShell activePath="/bao-cao" eyebrow="Kiểm soát vận hành" title="Báo cáo" subtitle="Doanh thu hành khách và tỷ lệ lấp đầy.">
      <LivePassengerReport initialPeriod={ky} />
    </PortalShell>
  );
}
