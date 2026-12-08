import type { Metadata } from "next";
import PortalShell from "../../_components/PortalShell";
import PortalPageLink from "../../_components/PortalPageLink";
import TicketBookingClient from "../_components/TicketBookingClient";

export const metadata: Metadata = { title: "Danh sách vé đã đặt" };

export default function CounterBookingsPage() {
  return <PortalShell activePath="/ve-xe" eyebrow="Bán vé & hành khách" title="Danh sách vé đã đặt"
    headerActions={<PortalPageLink href="/ve-xe" primary>Bán vé mới</PortalPageLink>}>
    <TicketBookingClient view="bookings" />
  </PortalShell>;
}
