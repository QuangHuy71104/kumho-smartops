import type { Metadata } from "next";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import TicketBookingClient from "../../_components/TicketBookingClient";

export const metadata: Metadata = { title: "Chi tiết vé đã đặt" };

export default async function CounterBookingDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nguon?: string }>;
}) {
  const { id } = await params;
  const { nguon } = await searchParams;
  return <PortalRecordPage activePath="/ve-xe" title="Chi tiết vé đã đặt" subtitle={id} backHref="/ve-xe/danh-sach">
    <TicketBookingClient view="booking" bookingId={id} source={nguon === "vnpay" ? "vnpay" : "main"} />
  </PortalRecordPage>;
}
