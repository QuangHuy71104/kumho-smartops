import "server-only";
import { bookingBasePath, isPracticeTrip } from "../../booking-demo-path.ts";
import { readTicketCatalog } from "./relational-workspace-state.ts";
export async function readPassengerCatalog() {
  const catalog = await readTicketCatalog();
  if (bookingBasePath) return catalog;
  const confirmedDays = new Set(catalog.trips.filter(t => !isPracticeTrip(t.id)).map(t => t.routeId + "/" + t.date));
  return {
    ...catalog,
    trips: catalog.trips.filter(t => !isPracticeTrip(t.id) || !confirmedDays.has(t.routeId + "/" + t.date)),
  };
}
