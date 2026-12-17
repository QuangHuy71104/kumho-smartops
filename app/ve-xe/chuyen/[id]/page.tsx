import { requireStaffPage } from "../../../../lib/supabase/server";
import type { Metadata } from "next";
import PortalPageLink from "../../../_components/PortalPageLink";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import TicketBookingClient from "../../_components/TicketBookingClient";

export const metadata: Metadata = { title: "Chọn ghế và bán vé" };

export default async function CounterTripPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tuyen?: string; ngay?: string }>;
}) {
  await requireStaffPage("booking:create");
  const { id } = await params;
  const { tuyen, ngay } = await searchParams;
  const backHref = typeof tuyen === "string" && typeof ngay === "string" ? `/ve-xe?${new URLSearchParams({ tuyen, ngay })}` : "/ve-xe";
  return <PortalRecordPage activePath="/ve-xe" title="Chọn ghế và bán vé" backHref={backHref}
    actions={<PortalPageLink href="/ve-xe/danh-sach">Vé đã đặt</PortalPageLink>}>
    <TicketBookingClient view="trip" tripId={id} />
  </PortalRecordPage>;
}
