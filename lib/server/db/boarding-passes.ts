import type { PoolClient } from "pg";
import { bookingBasePath } from "../../booking-demo-path.ts";
import { ONLINE_GOOGLE_EMAIL_SUFFIX } from "../payments/vnpay-google-session.ts";
import { scopeStaff, staffIdentity } from "./staff-pool.ts";
import "server-only";

import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { boardingWindow, type BoardingPass, type BoardingScan } from "../../boarding-pass.ts";
import { bookingTransaction } from "./passenger-bookings.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

export async function readBoardingPasses(userId: string, bookingIds?: string[]) {
  const { rows } = await getWorkspacePool().query<BoardingPass>(
    `SELECT booking.id AS "bookingId", orders.id AS "orderId", booking.route_label AS "routeLabel",
            trip.service_date::text AS date, to_char(trip.departure_time, 'HH24:MI') AS departure,
            trip.pickup_point AS "pickupPoint", seat.seat_code AS seat,
            seat.boarding_token::text AS token, to_json(seat.checked_in_at) #>> '{}' AS "checkedInAt"
       FROM public.booking_seats AS seat
       JOIN public.ticket_bookings AS booking ON booking.id = seat.booking_id
       JOIN public.passenger_booking_orders AS orders ON orders.id = booking.customer_order_id
       JOIN public.ticket_trips AS trip ON trip.id = booking.trip_id
      WHERE orders.auth_user_id = $1 AND booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Đã thanh toán'
        AND trip.status <> 'cancelled'
        AND CASE WHEN $2::text[] IS NULL THEN
          trip.service_date + trip.departure_time > statement_timestamp() AT TIME ZONE $3
          OR seat.checked_in_at > statement_timestamp() - interval '1 day'
        ELSE booking.id = ANY($2::text[]) END
      ORDER BY trip.service_date, trip.departure_time, booking.id, seat.seat_code
      LIMIT 150`,
    [userId, bookingIds ?? null, OPERATING_TIME_ZONE],
  );
  return rows;
}

export async function scanBoardingPass(token: string, managerId: string, activate: boolean, ownTripsOnly = false): Promise<BoardingScan> {
  const actor=await staffIdentity();
  return bookingTransaction(async (client) => {
    await scopeStaff(client,actor);
    if (ownTripsOnly) {
      const assigned = await client.query(`SELECT 1 FROM public.booking_seats seat JOIN public.ticket_bookings b ON b.id=seat.booking_id
        JOIN public.ticket_trips t ON t.id=b.trip_id JOIN public.driver_shifts s ON s.id=t.crew_shift_id
        JOIN public.staff_members m ON m.driver_id=s.driver_id AND m.enabled
        WHERE m.user_id=$1 AND seat.boarding_token=$2 AND t.accepted_at IS NOT NULL AND t.status='boarding'
        FOR SHARE OF t,s,m`, [managerId,token]);
      if (!assigned.rowCount) throw new ApplicationError("FORBIDDEN","Vé không thuộc chuyến bạn đang đón khách.");
    }
    return scanSeat(client, token, managerId, activate);
  });
}

export async function scanSeat(client: PoolClient, token: string, managerId: string, activate: boolean): Promise<BoardingScan> {
  const { rows: [reference] } = await client.query<{ orderId: string }>(
    `SELECT booking.customer_order_id AS "orderId"
       FROM public.booking_seats AS seat
       JOIN public.ticket_bookings AS booking ON booking.id = seat.booking_id
      WHERE seat.boarding_token = $1 AND booking.customer_order_id IS NOT NULL
        AND ($2::text IS NULL OR EXISTS (SELECT FROM public.app_user_profiles a
          WHERE a.auth_user_id=booking.customer_auth_user_id AND right(a.email,length($2))=$2))`,
    [token, bookingBasePath ? ONLINE_GOOGLE_EMAIL_SUFFIX : null],
  );
  if (!reference) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé lên xe.");
  await client.query("SELECT id FROM public.passenger_booking_orders WHERE id = $1 FOR UPDATE", [reference.orderId]);
  const { rows: [pass] } = await client.query<Omit<BoardingPass, "token"> & {
    bookingStatus: string; paymentStatus: string; tripStatus: string; departureAt: number; now: number;
  }>(
    `SELECT booking.id AS "bookingId", booking.customer_order_id AS "orderId", booking.route_label AS "routeLabel",
            trip.service_date::text AS date, to_char(trip.departure_time, 'HH24:MI') AS departure,
            trip.pickup_point AS "pickupPoint", seat.seat_code AS seat, to_json(seat.checked_in_at) #>> '{}' AS "checkedInAt",
            booking.status AS "bookingStatus", booking.payment_status AS "paymentStatus", trip.status AS "tripStatus",
            (extract(epoch FROM ((trip.service_date + trip.departure_time) AT TIME ZONE $2)) * 1000)::float8 AS "departureAt",
            (extract(epoch FROM clock_timestamp()) * 1000)::float8 AS now
       FROM public.booking_seats AS seat
       JOIN public.ticket_bookings AS booking ON booking.id = seat.booking_id
       JOIN public.ticket_trips AS trip ON trip.id = booking.trip_id
      WHERE seat.boarding_token = $1 ${bookingBasePath ? "" : "AND seat.absent_at IS NULL"} FOR UPDATE OF seat, booking, trip`,
    [token, OPERATING_TIME_ZONE],
  );
  if (!pass || pass.bookingStatus !== "Đã giữ chỗ" || pass.tripStatus === "cancelled") {
    throw new ApplicationError("INVALID_TRANSITION", "Vé đã hủy hoặc đang được đánh dấu vắng. Kiểm tra lại danh sách lên xe.");
  }
  if (pass.paymentStatus !== "Đã thanh toán") {
    throw new ApplicationError("INVALID_TRANSITION", "Vé chưa thanh toán. Ghi nhận thanh toán trước khi xác nhận lên xe.");
  }
  const { bookingId, orderId, routeLabel, date, departure, pickupPoint, seat, checkedInAt } = pass;
  const display = { bookingId, orderId, routeLabel, date, departure, pickupPoint, seat, checkedInAt };
  if (display.checkedInAt) return { ...display, canCheckIn: false, result: "used" };
  const window = boardingWindow(pass.departureAt, pass.now);
  if (pass.tripStatus !== "scheduled" && pass.tripStatus !== "boarding") return { ...display, canCheckIn: false, result: "closed" };
  if (window !== "open") return { ...display, canCheckIn: false, result: window };
  if (!activate) return { ...display, canCheckIn: true, result: "ready" };
  const { rows: [activated] } = await client.query<{ checkedInAt: string }>(
    `UPDATE public.booking_seats SET checked_in_at = clock_timestamp(), ${bookingBasePath ? "primary_checked_in_by" : "checked_in_by"} = $2
      WHERE boarding_token = $1 AND checked_in_at IS NULL RETURNING to_json(checked_in_at) #>> '{}' AS "checkedInAt"`,
    [token, managerId],
  );
  return { ...display, checkedInAt: activated.checkedInAt, canCheckIn: false, result: "activated" };
}
