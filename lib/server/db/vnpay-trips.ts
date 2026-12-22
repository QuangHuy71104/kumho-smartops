import "server-only";

import { createHash } from "node:crypto";
import { tripSaleState } from "../../../app/_lib/ticket-sale.ts";
import { HttpProblem } from "../http/problem.ts";
import type { VNPayTrip } from "../payments/vnpay-google-session.ts";
import { bookingTransaction, lockBookableTrips } from "./passenger-bookings.ts";
import { readPassengerCatalog } from "./passenger-catalog.ts";
import { isPracticeTrip } from "../../booking-demo-path.ts";

const tripUnavailable = () => new HttpProblem({
  status: 409,
  code: "VNPAY_TRIP_UNAVAILABLE",
  detail: "Chuyến đã đóng hoặc thông tin chuyến đã thay đổi. Vui lòng kiểm tra lại giỏ vé.",
});

export async function readVNPayTrips(tripIds: string[]): Promise<VNPayTrip[]> {
  if (tripIds.some(isPracticeTrip) && !tripIds.every(isPracticeTrip)) throw new HttpProblem({
    status: 409, code: "MIXED_TRIP_CART", detail: "Vui lòng đặt chuyến thực hành và chuyến vận hành trong hai đơn riêng.",
  });
  const { routes, trips } = await readPassengerCatalog();
  const now = Date.now();
  return tripIds.map((id) => {
    const trip = trips.find((entry) => entry.id === id);
    const route = routes.find((entry) => entry.id === trip?.routeId);
    if (!trip || !route || tripSaleState(trip, now) !== "open") throw tripUnavailable();
    const { id: tripId, routeId, date, departure, arrival, vehicle, serviceClass, pickupPoint,
      dropoffPoint, capacity, price, seatLayout } = trip;
    return { id: tripId, routeId, date, departure, arrival, vehicle, serviceClass, pickupPoint,
      dropoffPoint, capacity, price, seatLayout, route };
  });
}

export async function prepareVNPayTrips(trips: VNPayTrip[]) {
  return bookingTransaction(async (client) => {
    const tripMapping: Record<string, string> = {};
    const orderedTrips = [...trips].sort((a, b) => a.routeId.localeCompare(b.routeId)
      || a.date.localeCompare(b.date) || a.departure.localeCompare(b.departure));
    for (const trip of orderedTrips) {
      const { route } = trip;
      await client.query(
        `INSERT INTO public.ticket_routes (id, origin, destination, duration_label)
         VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [route.id, route.origin, route.destination, route.duration],
      );
      const values = [trip.routeId, trip.date, trip.departure, trip.arrival, trip.vehicle, trip.serviceClass,
        trip.pickupPoint, trip.dropoffPoint, trip.capacity, trip.price, trip.seatLayout ?? "seated"];
      // The Sandbox snapshot represents the exact version authorized by the main site.
      const id = "TRP-" + createHash("sha256").update(JSON.stringify([trip.id, ...values])).digest("hex").slice(0, 20).toUpperCase();
      await client.query(
        `INSERT INTO public.ticket_trips
           (route_id, service_date, departure_time, arrival_time, vehicle_display, service_class,
            pickup_point, dropoff_point, seat_capacity, ticket_price, seat_layout, id, published_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
         ON CONFLICT DO NOTHING`,
        [...values, id],
      );
      const { rows: [matching] } = await client.query<{ id: string }>(
        `SELECT trip.id FROM public.ticket_trips trip
          JOIN public.ticket_routes route ON route.id = trip.route_id
         WHERE trip.route_id = $1 AND trip.service_date = $2 AND trip.departure_time = $3
           AND trip.arrival_time = $4 AND trip.vehicle_display = $5 AND trip.service_class = $6
           AND trip.pickup_point = $7 AND trip.dropoff_point = $8 AND trip.seat_capacity = $9
           AND trip.ticket_price = $10 AND trip.seat_layout = $11
           AND route.origin = $12 AND route.destination = $13 AND trip.id = $14`,
        [...values, route.origin, route.destination, id],
      );
      if (!matching) {
        throw new HttpProblem({
          status: 409,
          code: "VNPAY_TRIP_CONFLICT",
          detail: "Chuyến này chưa thể thanh toán qua VNPay. Vui lòng chọn chuyến khác hoặc thanh toán tiền mặt tại quầy.",
        });
      }
      tripMapping[trip.id] = matching.id;
    }
    const destinationIds = Object.values(tripMapping);
    const bookable = await lockBookableTrips(client, destinationIds);
    if (bookable.size !== destinationIds.length) throw tripUnavailable();
    return tripMapping;
  });
}
