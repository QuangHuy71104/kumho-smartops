export const BOOKING_CUTOFF_MINUTES = 30;
export const BOOKING_CUTOFF_MS = BOOKING_CUTOFF_MINUTES * 60_000;

type TripClock = { date: string; departure: string; departureAt?: number };

export function tripDepartureAt(trip: TripClock) {
  return trip.departureAt ?? Date.parse(`${trip.date}T${trip.departure}:00+07:00`);
}

export function tripSaleState(trip: TripClock, now: number) {
  const departure = tripDepartureAt(trip);
  if (now >= departure) return "departed";
  if (now >= departure - BOOKING_CUTOFF_MS) return "closed";
  return "open";
}
