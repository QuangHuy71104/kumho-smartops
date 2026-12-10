import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PortalShell from "../../_components/PortalShell";
import PortalPageLink from "../../_components/PortalPageLink";
import TicketBookingClient from "../_components/TicketBookingClient";
import DemoBookingActivity from "../_components/DemoBookingActivity";
import { getCurrentAppUser } from "../../../lib/supabase/server";

export const metadata: Metadata = { title: "Danh sách vé đã đặt" };

export default async function CounterBookingsPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  return <PortalShell activePath="/ve-xe" eyebrow="Bán vé & hành khách" title="Danh sách vé đã đặt"
    headerActions={<PortalPageLink href="/ve-xe" primary>Bán vé mới</PortalPageLink>}>
    <TicketBookingClient view="bookings" />
    <DemoBookingActivity />
  </PortalShell>;
}
