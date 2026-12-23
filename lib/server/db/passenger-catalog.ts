import "server-only";
import { bookingBasePath } from "../../booking-demo-path.ts";
import { readTicketCatalog } from "./relational-workspace-state.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

// Only the passenger projection from readTicketCatalog crosses the workspace boundary.
export function readPracticeTicketCatalog() {
  const db = getWorkspacePool();
  return readTicketCatalog({
    query: (sql, values) => db.query(sql.replaceAll("public.", "ksops_practice."), values ? [...values] : undefined),
  });
}

export async function readPassengerCatalog() {
  const live = await readTicketCatalog();
  if (bookingBasePath) return live;
  let practice;
  try {
    practice = await readPracticeTicketCatalog();
  } catch (error) {
    console.warn("Practice timetable unavailable", (error as { code?: string }).code);
    return live;
  }
  const liveDays = new Set(live.trips.map(t => t.routeId + "/" + t.date));
  const extra = practice.trips.filter(t => !liveDays.has(t.routeId + "/" + t.date))
    .map(t => ({ ...t, id: t.id.replace(/^TRP-/, "TRP-TH-") }));
  const routes = new Map([...practice.routes, ...live.routes].map(route => [route.id, route]));
  return { routes: [...routes.values()], trips: [...live.trips, ...extra].sort((a,b) => a.departureAt-b.departureAt) };
}
