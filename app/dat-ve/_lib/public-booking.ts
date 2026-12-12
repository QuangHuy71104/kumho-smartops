import "server-only";

import { connection } from "next/server";
import { readTicketCatalog } from "../../../lib/server/db/relational-workspace-state.ts";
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
    const catalog = await readTicketCatalog();
    return { user: await userRequest, authConfigured, serverTime: Date.now(), catalog, catalogState: "connected" as const };
  } catch (error) {
    console.warn("KumhoGo ticket catalog unavailable.", databaseFailureReason(error));
  }
  const serverTime = Date.now();
  return { user: await userRequest, authConfigured, serverTime, catalog: { routes: [], trips: [] }, catalogState: "schedule-only" as const };
}
