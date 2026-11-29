import "server-only";

import { connection } from "next/server";
import { readTicketCatalog } from "../../../lib/server/db/relational-workspace-state.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { buildTicketTrips, ticketRoutes } from "../../ve-xe/_lib/ticket-data.ts";
import { operatingDate } from "../../_lib/operating-time.ts";
import { tripSaleState } from "../../_lib/ticket-sale.ts";

function scheduledTrips(serverTime: number) {
  const trips = buildTicketTrips(operatingDate(new Date(serverTime)));
  return { routes: ticketRoutes, trips: trips.filter((trip) => tripSaleState(trip, serverTime) !== "departed") };
}

export async function publicBookingProps() {
  await connection();
  const userRequest = getCurrentAppUser().catch(() => null);
  const authConfigured = isCustomerAuthConfigured();
  if (!process.env.DATABASE_URL?.trim()) {
    const serverTime = Date.now();
    return { user: await userRequest, authConfigured, serverTime, catalog: scheduledTrips(serverTime), catalogState: "sample" as const };
  }
  try {
    const catalog = await readTicketCatalog();
    if (catalog.routes.length && catalog.trips.length) {
      return { user: await userRequest, authConfigured, serverTime: Date.now(), catalog, catalogState: "connected" as const };
    }
    console.warn("KumhoGo ticket catalog contains no active timetable.");
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    console.warn("KumhoGo ticket catalog unavailable.", typeof code === "string" && /^[A-Z0-9_]{1,32}$/u.test(code) ? code : "UNKNOWN");
  }
  const serverTime = Date.now();
  return { user: await userRequest, authConfigured, serverTime, catalog: scheduledTrips(serverTime), catalogState: "schedule-only" as const };
}
