import Signals from "./Signals";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { readTicketCatalog } from "../../lib/server/db/relational-workspace-state";
import { summarizeSales } from "../../lib/ticket-sales";
import { readTicketSales } from "../../lib/server/db/passenger-report";
import { getStaffPool } from "../../lib/server/db/staff-pool";
import { roleLabels, staffCan } from "../../lib/staff-access";
import { requireStaffPage } from "../../lib/supabase/server";
import { operatingDate } from "../_lib/operating-time";
import PortalShell from "../_components/PortalShell";
import PortalPageLink from "../_components/PortalPageLink";
import { formatDemoPrice } from "../ve-xe/_lib/ticket-data";
import reports from "../bao-cao/Reports.module.css";
import records from "../_components/PortalRecords.module.css";

export const metadata: Metadata = { title: "Bàn điều hành quản lý" };

export default async function ManagerDashboardPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const { role } = await requireStaffPage("dashboard:read");
  if (role === "driver") redirect("/quan-tri/van-hanh");
  const { loi } = await searchParams;
  const [catalog, revenue, support] = await Promise.all([
    readTicketCatalog(getStaffPool()),
    staffCan(role, "report:read") ? readTicketSales(7) : null,
    staffCan(role, "customer:read") ? getStaffPool().query<{ count: number }>("SELECT count(*)::int AS count FROM public.customer_support_requests WHERE resolved_at IS NULL") : null,
  ]);
  const today = operatingDate();
  const tripsToday = catalog.trips.filter((trip) => trip.date === today);
  const seatsHeld = tripsToday.reduce((total, trip) => total + trip.reservedSeats.length, 0);
  const sales = revenue && summarizeSales(revenue.rows.filter(row => !row.sandbox));
  const sandbox = revenue?.includeOnline && summarizeSales(revenue.rows.filter(row => row.sandbox));
  return (
    <PortalShell activePath="/quan-tri" eyebrow={roleLabels[role]} title="Tổng quan"
      subtitle={role === "manager" ? "Theo dõi bán vé, điều phối và công việc trong ca." : "Theo dõi chuyến xe và công việc trong ca."}
      headerActions={<div className={records.actions}>
        {staffCan(role, "news:manage") && <PortalPageLink href="/quan-tri/tin-tuc">Quản lý tin tức</PortalPageLink>}
        {staffCan(role, "staff:manage") && <PortalPageLink href="/quan-tri/phan-quyen" primary>Phân quyền nhân viên</PortalPageLink>}
      </div>}>
      {loi === "phan-quyen" && <p role="alert">Bạn chưa được cấp quyền vào mục này. Hãy liên hệ quản lý tổng nếu cần truy cập.</p>}
      <section className={reports.metricGrid} aria-label="Tổng quan từ dữ liệu vận hành">
        <article><span>Chuyến còn mở lịch hôm nay</span><strong>{tripsToday.length}</strong></article>
        <article><span>Chỗ đã giữ trên các chuyến này</span><strong>{seatsHeld}</strong></article>
        {sales && <article><span>Thu sau hoàn · vé đặt 7 ngày qua</span><strong>{formatDemoPrice(sales.net)}</strong>
          <small>{sales.orders} đơn · {sales.waiting} chỗ chờ thanh toán</small></article>}
        {sandbox && <article><span>VNPay Sandbox · vé đặt 7 ngày qua</span>
          {revenue?.unavailable ? <p role="alert">Chưa tải được vé VNPay</p> : <>
            <strong>{formatDemoPrice(sandbox.net)}</strong><small>{sandbox.orders} đơn · {sandbox.sold} chỗ đã thanh toán</small>
          </>}</article>}
        {support && <article><span>Yêu cầu hỗ trợ chưa hoàn tất</span><strong>{support.rows[0].count}</strong></article>}
      </section>
      {role==="manager"&&<Signals/>}
      <nav className={records.actions} aria-label="Đi tới phân hệ">
        {staffCan(role, "booking:create") && <PortalPageLink href="/ve-xe" primary>Bán vé mới</PortalPageLink>}
        {staffCan(role, "timetable:manage") && <>
          <PortalPageLink href="/ve-xe/lich-chay" primary>Quản lý lịch chạy</PortalPageLink>
          <PortalPageLink href="/quan-tri/trong-ca">Lịch chạy trong ngày</PortalPageLink>
        </>}
        {staffCan(role, "customer:read") && <PortalPageLink href="/quan-tri/ho-tro">Xử lý hỗ trợ</PortalPageLink>}
        {staffCan(role, "report:read") && <PortalPageLink href="/bao-cao" primary>Báo cáo vé</PortalPageLink>}
        {staffCan(role, "staff:manage") && <PortalPageLink href="/quan-tri/nhan-su">Chi nhánh và nhân viên</PortalPageLink>}
        {staffCan(role, "staff:manage") && <PortalPageLink href="/quan-tri/nhat-ky">Nhật ký hoạt động</PortalPageLink>}
        {role==="manager"&&<PortalPageLink href="/quan-tri/uu-dai">Ưu đãi thành viên</PortalPageLink>}
        {staffCan(role, "trip:operate") && <PortalPageLink href="/quan-tri/van-hanh">Vận hành chuyến</PortalPageLink>}
        {staffCan(role, "cash:operate") && <PortalPageLink href="/quan-tri/so-quy">Sổ quỹ và bàn giao ca</PortalPageLink>}
        {staffCan(role, "report:read") && <PortalPageLink href="/quan-tri/doi-soat">Đối soát và chi phí</PortalPageLink>}
        {staffCan(role, "cargo-order:read") && <PortalPageLink href="/quan-tri/van-don">Gửi hàng và COD</PortalPageLink>}
        <PortalPageLink href="/ve-xe/danh-sach">Vé đã đặt</PortalPageLink>
      </nav>
    </PortalShell>
  );
}
