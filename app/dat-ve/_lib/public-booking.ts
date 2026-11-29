import "server-only";

import { readTicketCatalog } from "../../../lib/server/db/relational-workspace-state.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { buildTicketTrips, ticketRoutes } from "../../ve-xe/_lib/ticket-data.ts";
import { operatingDate } from "../../_lib/operating-time.ts";
import { tripSaleState } from "../../_lib/ticket-sale.ts";

export async function publicBookingProps() {
  const user = await getCurrentAppUser().catch(() => null);
  const authConfigured = isCustomerAuthConfigured();
  if (!process.env.DATABASE_URL?.trim()) {
    const serverTime = Date.now();
    const trips = buildTicketTrips(operatingDate(new Date(serverTime))).filter((trip) => tripSaleState(trip, serverTime) !== "departed");
    return { user, authConfigured, serverTime, catalog: { routes: ticketRoutes, trips }, catalogState: "sample" as const };
  }
  try {
    const catalog = await readTicketCatalog();
    return { user, authConfigured, serverTime: Date.now(), catalog, catalogState: "connected" as const };
  } catch {
    return { user, authConfigured, serverTime: Date.now(), catalog: { routes: [], trips: [] }, catalogState: "unavailable" as const };
  }
}
