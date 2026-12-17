import type { Metadata } from "next";
import PortalShell from "../../_components/PortalShell";
import PortalPageLink from "../../_components/PortalPageLink";
import TicketBookingClient from "../_components/TicketBookingClient";
import { staffCan } from "../../../lib/staff-access";
import { bookingPath } from "../../../lib/booking-demo-path";
import styles from "../Tickets.module.css";
import { requireStaffPage } from "../../../lib/supabase/server";

export const metadata: Metadata = { title: "Danh sách vé đã đặt" };

export default async function CounterBookingsPage() {
  const { role } = await requireStaffPage("booking:read");
  return <PortalShell activePath="/ve-xe" eyebrow="Bán vé & hành khách" title="Danh sách vé đã đặt"
    headerActions={<>
      {staffCan(role, "booking:create") && <PortalPageLink href="/ve-xe" primary>Bán vé mới</PortalPageLink>}
      {staffCan(role, "boarding:scan") && <a className={styles.scanLink} href={bookingPath("/ve-xe/quet-ve")}>Quét vé lên xe</a>}
      {staffCan(role, "timetable:manage") && <PortalPageLink href="/ve-xe/lich-chay">Quản lý lịch chạy</PortalPageLink>}
    </>}>
    <TicketBookingClient view="bookings" />
  </PortalShell>;
}
