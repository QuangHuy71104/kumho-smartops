import "server-only";

import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

export function reportDays(value: unknown) {
  return value === "7" ? 7 : value === "90" ? 90 : 30;
}

export type PassengerReportRow = {
  day: string; route: string; trips: number; capacity: number; sold: number; boarded: number; gross: string; refunded: string;
};

export async function readPassengerReport(days: number) {
  const result = await getWorkspacePool().query<PassengerReportRow>(`
    WITH trip_totals AS (
      SELECT trip.id, trip.route_id, trip.service_date, trip.seat_capacity,
        coalesce(sum(ticket.total_amount) FILTER (WHERE ticket.payment_status = 'Đã thanh toán'), 0) AS gross,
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
      WHERE trip.published_at IS NOT NULL
        AND (trip.status <> 'cancelled' OR ticket.id IS NOT NULL)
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
