import "server-only";

import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { salesPeriod, ticketSales, summarizeSales, type SaleBooking } from "../../ticket-sales.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import type { Report } from "../reports/files.ts";
import { requestVNPayBookings } from "../payments/vnpay-manager-bookings.ts";
import { primaryVNPayCheckoutEnabled } from "../payments/vnpay-google-session.ts";
import { getStaffPool, staffIdentity } from "./staff-pool.ts";

export function reportDays(value: unknown) {
  return value === "7" ? 7 : value === "90" ? 90 : 30;
}

export type PassengerReportRow = {
  day: string; route: string; trips: number; capacity: number; sold: number; boarded: number; gross: string; refunded: string;
};

export async function readPassengerReport(days: number) {
  const result = await getStaffPool().query<PassengerReportRow>(`
    WITH trip_totals AS (
      SELECT trip.id, trip.route_id, trip.service_date, trip.seat_capacity,
        coalesce(sum(ticket.total_amount) FILTER (WHERE ticket.payment_status = 'Đã thanh toán'
          AND (ticket.status = 'Đã giữ chỗ' OR ticket.refund_status IN ('pending','refunded'))), 0) AS gross,
        coalesce(sum(ticket.refund_amount) FILTER (WHERE ticket.refund_status = 'refunded'), 0) AS refunded,
        coalesce(sum(seats.count) FILTER (WHERE ticket.status = 'Đã giữ chỗ' AND ticket.payment_status = 'Đã thanh toán'), 0) AS sold,
        coalesce(sum(seats.boarded) FILTER (WHERE ticket.status = 'Đã giữ chỗ' AND ticket.payment_status = 'Đã thanh toán'), 0) AS boarded
      FROM public.ticket_trips trip
      LEFT JOIN public.ticket_bookings ticket ON ticket.trip_id = trip.id AND NOT EXISTS (
        SELECT 1 FROM public.passenger_booking_orders orders
        WHERE orders.id = ticket.customer_order_id AND orders.automatic_slot IS NOT NULL
      )
      LEFT JOIN LATERAL (
        SELECT count(*) AS count, count(*) FILTER (WHERE checked_in_at IS NOT NULL) AS boarded
        FROM public.booking_seats WHERE booking_id = ticket.id
      ) seats ON true
      WHERE ((trip.published_at IS NOT NULL AND trip.status <> 'cancelled') OR EXISTS (
        SELECT 1 FROM public.ticket_bookings historical WHERE historical.trip_id=trip.id
          AND historical.payment_status='Đã thanh toán' AND (historical.status='Đã giữ chỗ' OR historical.refund_status IS NOT NULL)
          AND NOT EXISTS (SELECT FROM public.passenger_booking_orders o WHERE o.id=historical.customer_order_id AND o.automatic_slot IS NOT NULL)
      ))
        AND trip.service_date BETWEEN (clock_timestamp() AT TIME ZONE $2)::date - ($1::int - 1)
                                  AND (clock_timestamp() AT TIME ZONE $2)::date
      GROUP BY trip.id
    )
    SELECT totals.service_date::text AS day, route.origin || ' → ' || route.destination AS route,
      count(*)::int AS trips, sum(totals.seat_capacity)::int AS capacity,
      sum(totals.sold)::int AS sold, sum(totals.boarded)::int AS boarded,
      sum(totals.gross)::text AS gross, sum(totals.refunded)::text AS refunded
    FROM trip_totals totals JOIN public.ticket_routes route ON route.id = totals.route_id
    GROUP BY totals.service_date, route.id, route.origin, route.destination
    ORDER BY totals.service_date DESC, route.origin, route.destination`, [days, OPERATING_TIME_ZONE]);
  return result.rows;
}

export async function readTicketSales(days: number) {
  const actor = await staffIdentity();
  const now = new Date();
  const { start, end } = salesPeriod(days, now);
  const includeOnline = actor.role === "manager" && primaryVNPayCheckoutEnabled();
  const [local, online] = await Promise.all([
    getStaffPool().query<SaleBooking>(`
      SELECT b.id,b.customer_order_id AS "customerOrderId", to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
        b.service_date::text AS date, to_char(b.departure_time,'HH24:MI') AS departure,
        b.route_label AS "routeLabel", b.booking_channel AS "bookingChannel",
        b.payment_method AS "paymentMethod", b.payment_status AS "paymentStatus",
        b.status,b.total_amount::float8 AS total,b.refund_status AS "refundStatus",
        b.refund_amount AS "refundAmount",to_char(o.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "holdExpiresAt",
        o.hold_expired_at IS NOT NULL AS "holdExpired",
        ARRAY(SELECT seat_code FROM public.booking_seats WHERE booking_id=b.id) AS seats,
        (SELECT CASE WHEN p.status='pending' AND p.expires_at<=now() THEN 'failed' ELSE p.status END
         FROM public.passenger_order_payments p WHERE p.order_id=b.customer_order_id
         ORDER BY (p.status='review') DESC, p.created_at DESC LIMIT 1) AS "onlineStatus"
      FROM public.ticket_bookings b
      LEFT JOIN public.passenger_booking_orders o ON o.id=b.customer_order_id
      WHERE o.automatic_slot IS NULL AND b.created_at >= $1::date::timestamp AT TIME ZONE $3
        AND b.created_at < ($2::date+1)::timestamp AT TIME ZONE $3
    `, [start, end, OPERATING_TIME_ZONE]),
    includeOnline ? requestVNPayBookings({ action: "list" }).catch(() => null) : [],
  ]);
  const rows = ticketSales(local.rows, online ?? [], days, now);
  return { rows, start, end, includeOnline, unavailable: online === null };
}

export async function salesReport(days: number): Promise<Report> {
  const { rows, start, end, unavailable } = await readTicketSales(days);
  if (unavailable) throw new ApplicationError("DATABASE_UNAVAILABLE", "Chưa tải được vé VNPay. Vui lòng thử xuất lại sau.");
  const groups = Map.groupBy(rows, row => JSON.stringify([row.day, row.route, row.sandbox]));
  return {
    title: "Vé theo ngày đặt và tuyến",
    caption: start + " – " + end + " · VND · VNPay Sandbox được thống kê riêng theo nguồn",
    columns: ["Ngày đặt", "Tuyến", "Nguồn", "Đơn", "Chỗ đã trả", "Chờ thu", "Đã trả", "Đã hoàn", "Sau hoàn"],
    wide: 1,
    // Summing across the two sources would include sandbox money in the cash ledger.
    amounts: [],
    rows: Array.from(groups.values(), entries => {
      const first = entries[0];
      const sum = summarizeSales(entries);
      return [first.day, first.route, first.sandbox ? "VNPay Sandbox" : "Vận hành",
        sum.orders, sum.sold, sum.due, sum.gross, sum.refunded, sum.net];
    }),
  };
}
