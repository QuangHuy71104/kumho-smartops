import { requireStaffPage } from "../../lib/supabase/server";
import { staffCan } from "../../lib/staff-access";
import { bookingPath } from "../../lib/booking-demo-path";
import type { Metadata } from "next";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import TicketBookingClient from "./_components/TicketBookingClient";
import styles from "./Tickets.module.css";

export const metadata: Metadata = {
  title: "Bán vé & đặt chỗ",
  description: "Tra cứu chuyến, chọn ghế và quản lý giao dịch bán vé.",
};

export default async function PassengerTicketsPage({ searchParams }: { searchParams: Promise<{ tuyen?: string; ngay?: string }> }) {
  const { role } = await requireStaffPage("booking:create");
  const { tuyen, ngay } = await searchParams;
  const initialSearch = typeof tuyen === "string" && typeof ngay === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(ngay)
    ? { routeId: tuyen, date: ngay }
    : undefined;
  return (
    <PortalShell
      activePath="/ve-xe"
      eyebrow="Bán vé & hành khách"
      title="Bán vé & đặt chỗ"
      subtitle="Chọn tuyến và ngày khởi hành để tìm chuyến bán vé."
      headerActions={<>
        <PortalPageLink href="/quan-tri/so-quy">Sổ quỹ</PortalPageLink>
        {/* Full navigation applies the camera Permissions-Policy for the scanner. */}
        {staffCan(role, "boarding:scan") && <a className={styles.scanLink} href={bookingPath("/ve-xe/quet-ve")}>Quét vé lên xe</a>}
        <PortalPageLink href="/ve-xe/danh-sach" primary>Danh sách vé đã đặt</PortalPageLink>
        {staffCan(role, "timetable:manage") && <PortalPageLink href="/ve-xe/lich-chay">Quản lý lịch chạy</PortalPageLink>}
      </>}
    >
      <TicketBookingClient initialSearch={initialSearch} />
    </PortalShell>
  );
}
