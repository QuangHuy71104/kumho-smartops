import { addOperatingDays, operatingDate } from "../../_lib/operating-time.ts";
import type { TicketRoute, TicketTrip } from "../../ve-xe/_lib/ticket-data.ts";

export type BookingSearch = { routeId: string; date: string };
export type BookingCatalog = { routes: TicketRoute[]; trips: TicketTrip[] };

const dayLabel = new Intl.DateTimeFormat("vi-VN", { weekday: "short", timeZone: "UTC" });
const englishDayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

export function isTravelDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function resolveBookingSearch(catalog: BookingCatalog, routeId: unknown, date: unknown, today = operatingDate()): BookingSearch {
  const selectedDate = isTravelDate(date) && date >= today ? date : today;
  const suggestedTrip = catalog.trips.find((trip) => trip.date === selectedDate) ?? catalog.trips[0];
  const route = catalog.routes.find((item) => item.id === routeId)
    ?? catalog.routes.find((item) => item.id === suggestedTrip?.routeId)
    ?? catalog.routes[0];
  return { routeId: route?.id ?? "", date: selectedDate };
}

export function bookingSearchHref({ routeId, date }: BookingSearch) {
  return `/dat-ve?${new URLSearchParams({ tuyen: routeId, ngay: date })}`;
}

export function nearbyTravelDates(selectedDate: string, today: string, language: "vi" | "en" = "vi") {
  const twoDaysEarlier = addOperatingDays(selectedDate, -2);
  const start = twoDaysEarlier >= today ? twoDaysEarlier : today;
  return Array.from({ length: 5 }, (_, index) => addOperatingDays(start, index)).filter(isTravelDate).map((date) => ({
    date,
    weekday: date === today ? (language === "en" ? "Today" : "Hôm nay")
      : (language === "en" ? englishDayLabel : dayLabel).format(new Date(`${date}T12:00:00Z`)),
    shortDate: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
  }));
}
