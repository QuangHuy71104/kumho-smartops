import "server-only";

import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

type DemoWebBooking = {
  id: string; customerId: string; customerName: string; route: string;
  date: string; departure: string; placed: string; customerPhone: string;
  passengerCount: number; amount: string; status: string; todayCount: number;
};

export async function listDemoWebBookings() {
  const { rows } = await getWorkspacePool().query<DemoWebBooking>(`
    SELECT booking.id, customer.id AS "customerId", customer.display_name AS "customerName", customer.contact_phone AS "customerPhone",
           route.origin || ' → ' || route.destination AS route, booking.trip_date::text AS date,
           left(booking.departure::text, 5) AS departure, to_char(booking.created_at AT TIME ZONE $1, 'DD/MM HH24:MI') AS placed,
           booking.passenger_count AS "passengerCount", booking.sample_total::text AS amount, booking.status,
           (count(*) FILTER (WHERE (booking.created_at AT TIME ZONE $1)::date = (statement_timestamp() AT TIME ZONE $1)::date)
             OVER ())::int AS "todayCount"
    FROM public.demo_web_bookings booking
    JOIN public.customers customer ON customer.id = booking.customer_id AND customer.organization_id = 'KSO-TRANSPORT'
    JOIN public.ticket_routes route ON route.id = booking.route_id
    WHERE booking.created_at >= statement_timestamp() - interval '7 days'
    ORDER BY booking.created_at DESC, booking.id DESC LIMIT 24`, [OPERATING_TIME_ZONE]);
  return { items: rows, todayCount: rows[0]?.todayCount ?? 0 };
}
