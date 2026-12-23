import { isPracticeTrip } from "../../../../../lib/booking-demo-path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BOOKING_CODE, ORDER_CODE, cancellationDeadline, ticketDetailHref } from "../../../../../lib/customer-orders";
import { readCustomerOrders } from "../../../../../lib/server/db/customer-orders";
import { readTicketCatalog } from "../../../../../lib/server/db/relational-workspace-state";
import { customerLoginHref } from "../../../../../lib/supabase/customer-return";
import { getCurrentAppUser } from "../../../../../lib/supabase/server";
import { tripSaleState } from "../../../../_lib/ticket-sale";
import ChangeTicketForm from "../../../_components/ChangeTicketForm";
import { publicTranslator } from "../../../_lib/preferences";
import layout from "../../../public.module.css";
import page from "../../../secondary.module.css";

export const metadata: Metadata = { title: "Đổi chuyến", robots: { index: false, follow: false } };

export default async function ChangeTicketPage({ params, searchParams }: {
  params: Promise<{ code: string }>; searchParams: Promise<{ ve?: string | string[] }>;
}) {
  const [{ code }, { ve }, user, t] = await Promise.all([params, searchParams, getCurrentAppUser(), publicTranslator()]);
  if (!ORDER_CODE.test(code) || typeof ve !== "string" || !BOOKING_CODE.test(ve)) notFound();
  const returnHref = ticketDetailHref(code, ve);
  if (!user || user.isGuest) redirect(customerLoginHref(returnHref));
  const [order] = await readCustomerOrders({ userId: user.id, code, exact: true });
  const item = order?.items.find((entry) => entry.bookingId === ve);
  if (!item) notFound();
  const eligible = item.status === "Đã giữ chỗ" && !order.expired && !["pending", "review"].includes(order.online_status ?? "") &&
    order.serverTime <= cancellationDeadline(item.departureAt, item.paymentStatus);
  const trips = eligible ? (await readTicketCatalog()).trips.filter((trip) => !isPracticeTrip(trip.id) && trip.id !== item.tripId
    && trip.routeId === item.routeId && tripSaleState(trip, order.serverTime) === "open"
    && trip.capacity - trip.reservedSeats.length >= item.seats.length) : [];

  return <div className={`${layout.frame} ${page.shell}`}>
    <section className={page.panel}>
      <Link className={page.textLink} href={returnHref}>{t("Quay lại chi tiết vé")}</Link>
      <h1>{t("Đổi chuyến")}</h1>
      <p>{item.routeLabel} · {ve}</p>
      {eligible ? <ChangeTicketForm orderId={code} id={ve} fromTripId={item.tripId} trips={trips}
        count={item.seats.length} oldTotal={Number(item.lineTotal)} transferFee={Number(item.transferFee ?? 0)}
        paid={item.paymentStatus === "Đã thanh toán"} />
        : <p>{t("Vé này chưa đủ điều kiện đổi trực tuyến.")} <Link href="/lien-he#request-heading">{t("Liên hệ hỗ trợ")}</Link></p>}
    </section>
  </div>;
}
