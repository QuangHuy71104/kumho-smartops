import "server-only";

import { bookingBasePath } from "../../../lib/booking-demo-path.ts";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool.ts";
import type { TicketRoute } from "../../ve-xe/_lib/ticket-data.ts";
import { connection } from "next/server";
import { readPassengerCatalog } from "../../../lib/server/db/passenger-catalog.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";

function databaseFailureReason(error: unknown) {
  if (!(error instanceof Error)) return "UNKNOWN";
  const message = error.message.toLowerCase();
  if (/tenant\s*(?:\/|or)\s*user.*not found/u.test(message)) return "POOLER_TENANT_NOT_FOUND";
  if (message.includes("password authentication failed")) return "PASSWORD_AUTHENTICATION_FAILED";
  if (message.includes("circuit breaker open")) return "POOLER_CIRCUIT_BREAKER_OPEN";
  if (message.includes("max client connections reached")) return "POOLER_CONNECTION_LIMIT";
  if (message.includes("failed to connect to database")) return "POOLER_UPSTREAM_CONNECTION_FAILED";
  const code = "code" in error ? error.code : null;
  return typeof code === "string" && /^[A-Z0-9_]{1,32}$/u.test(code) ? code : "UNKNOWN";
}

export async function publicBookingProps() {
  await connection();
  const userRequest = getCurrentAppUser().catch(() => null);
  const authConfigured = isCustomerAuthConfigured();
  try {
    const catalog = await readPassengerCatalog();
    return {
      user: await userRequest,
      authConfigured,
      serverTime: Date.now(),
      catalog,
      catalogState: "connected" as const,
    };
  } catch (error) {
    console.warn("KumhoGo ticket catalog unavailable.", databaseFailureReason(error));
  }
  const serverTime = Date.now();
  return {
    user: await userRequest,
    authConfigured,
    serverTime,
    catalog: { routes: [], trips: [] },
    catalogState: "schedule-only" as const,
  };
}

export type PlannedDeparture = { routeId: string; date: string; departure: string; departureAt: number };

export async function publicTimetableProps() {
  const data = await publicBookingProps();
  const planned: PlannedDeparture[] = [];
  const routes: TicketRoute[] = [...data.catalog.routes];
  if (!bookingBasePath && data.catalogState === "connected") {
    try {
      const { rows } = await getWorkspacePool().query<TicketRoute & Omit<PlannedDeparture, "routeId">>(
        `SELECT r.id,r.origin,r.destination,r.duration_label AS duration,
          c.service_date::text AS date,to_char(c.departure,'HH24:MI') AS departure,
          (extract(epoch FROM ((c.service_date+c.departure) AT TIME ZONE 'Asia/Ho_Chi_Minh'))*1000)::float8 AS "departureAt"
         FROM public.service_calendar c JOIN public.ticket_routes r ON c.route_id=r.id AND r.status='active'
         WHERE c.trip_id IS NULL AND (c.service_date+c.departure) AT TIME ZONE 'Asia/Ho_Chi_Minh' > now()
         ORDER BY c.service_date,c.departure,r.origin LIMIT 2000`,
      );
      const assigned = new Set(data.catalog.trips.map(trip => trip.routeId + "/" + trip.date + "/" + trip.departure));
      for (const { id, origin, destination, duration, date, departure, departureAt } of rows) {
        if (assigned.has(id + "/" + date + "/" + departure)) continue;
        if (!routes.some((r) => r.id === id)) routes.push({ id, origin, destination, duration });
        planned.push({ routeId: id, date, departure, departureAt });
      }
    } catch (error) {
      console.warn("KumhoGo calendar unavailable.", databaseFailureReason(error));
    }
  }
  return { ...data, catalog: { ...data.catalog, routes }, planned };
}
