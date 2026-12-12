import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readTicketCatalog } from "../../lib/server/db/relational-workspace-state";
import { readPassengerReport } from "../../lib/server/db/passenger-report";
import { getWorkspacePool } from "../../lib/server/db/workspace-pool";
import { getCurrentAppUser } from "../../lib/supabase/server";
import { operatingDate } from "../_lib/operating-time";
import PortalShell from "../_components/PortalShell";
import PortalPageLink from "../_components/PortalPageLink";
import { formatDemoPrice } from "../ve-xe/_lib/ticket-data";
import reports from "../bao-cao/Reports.module.css";
import records from "../_components/PortalRecords.module.css";

export const metadata: Metadata = { title: "Bàn điều hành quản lý" };

export default async function ManagerDashboardPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const [catalog, revenue, { rows: [support] }] = await Promise.all([
    readTicketCatalog(),
    readPassengerReport(7),
    getWorkspacePool().query<{ count: number }>("SELECT count(*)::int AS count FROM public.customer_support_requests WHERE resolved_at IS NULL"),
  ]);
  const today = operatingDate();
  const tripsToday = catalog.trips.filter((trip) => trip.date === today);
  const seatsHeld = tripsToday.reduce((total, trip) => total + trip.reservedSeats.length, 0);
  const net = revenue.reduce((total, row) => total + Number(row.gross) - Number(row.refunded), 0);
  return (
    <PortalShell activePath="/quan-tri" eyebrow="Quản lý vận hành" title="Tổng quan" subtitle="Theo dõi bán vé, điều phối và công việc trong ca."
      headerActions={<PortalPageLink href="/quan-tri/tin-tuc">Quản lý tin tức</PortalPageLink>}>
      <section className={reports.metricGrid} aria-label="Tổng quan từ dữ liệu vận hành">
        <article><span>Chuyến còn mở lịch hôm nay</span><strong>{tripsToday.length}</strong></article>
        <article><span>Chỗ đã giữ trên các chuyến này</span><strong>{seatsHeld}</strong></article>
        <article><span>Thu sau hoàn theo ngày chạy · 7 ngày</span><strong>{formatDemoPrice(net)}</strong></article>
        <article><span>Yêu cầu hỗ trợ chưa hoàn tất</span><strong>{support.count}</strong></article>
      </section>
      <nav className={records.actions} aria-label="Đi tới phân hệ">
        <PortalPageLink href="/ve-xe/lich-chay" primary>Quản lý lịch chạy</PortalPageLink>
        <PortalPageLink href="/quan-tri/trong-ca">Lịch chạy trong ngày</PortalPageLink>
        <PortalPageLink href="/quan-tri/ho-tro">Xử lý hỗ trợ</PortalPageLink>
        <PortalPageLink href="/bao-cao">Báo cáo vé</PortalPageLink>
      </nav>
    </PortalShell>
  );
}
