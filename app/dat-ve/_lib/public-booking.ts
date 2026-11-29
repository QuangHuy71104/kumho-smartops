import "server-only";

import { readTicketCatalog } from "../../../lib/server/db/relational-workspace-state.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { ticketRoutes, ticketTrips } from "../../ve-xe/_lib/ticket-data.ts";

export async function publicBookingProps() {
  const user = await getCurrentAppUser().catch(() => null);
  const authConfigured = isCustomerAuthConfigured();
  if (!process.env.DATABASE_URL?.trim()) return { user, authConfigured, catalog: { routes: ticketRoutes, trips: ticketTrips }, catalogState: "sample" as const };
  try {
    const catalog = await readTicketCatalog();
    return { user, authConfigured, catalog, catalogState: "connected" as const };
  } catch {
    return { user, authConfigured, catalog: { routes: [], trips: [] }, catalogState: "unavailable" as const };
  }
}
