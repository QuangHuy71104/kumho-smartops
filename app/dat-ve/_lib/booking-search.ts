import { addOperatingDays, operatingDate } from "../../_lib/operating-time.ts";
import type { TicketRoute, TicketTrip } from "../../ve-xe/_lib/ticket-data.ts";

export type BookingSearch = { routeId: string; date: string };
export type BookingCatalog = { routes: TicketRoute[]; trips: TicketTrip[] };

const dayLabel = new Intl.DateTimeFormat("vi-VN", { weekday: "short", timeZone: "UTC" });

export function isTravelDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function resolveBookingSearch(catalog: BookingCatalog, routeId: unknown, date: unknown, today = operatingDate()): BookingSearch {
  const route = catalog.routes.find((item) => item.id === routeId)
    ?? catalog.routes.find((item) => item.id === catalog.trips[0]?.routeId)
    ?? catalog.routes[0];
  const firstDay = catalog.trips.find((trip) => trip.routeId === route?.id && trip.date >= today)?.date;
  return { routeId: route?.id ?? "", date: isTravelDate(date) && date >= today ? date : firstDay ?? today };
}

export function bookingSearchHref({ routeId, date }: BookingSearch) {
  return `/dat-ve?${new URLSearchParams({ tuyen: routeId, ngay: date })}`;
}

export function nearbyTravelDates(selectedDate: string, today: string) {
  const twoDaysEarlier = addOperatingDays(selectedDate, -2);
  const start = twoDaysEarlier >= today ? twoDaysEarlier : today;
  return Array.from({ length: 5 }, (_, index) => addOperatingDays(start, index)).filter(isTravelDate).map((date) => ({
    date,
    weekday: date === today ? "Hôm nay" : dayLabel.format(new Date(`${date}T12:00:00Z`)),
    shortDate: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
  }));
}
