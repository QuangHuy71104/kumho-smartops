import type { NextRequest } from "next/server";
import { applyOnePayResult } from "../../../../../../lib/server/db/passenger-payments.ts";
import { confirmedOnePayResult, onePayConfig } from "../../../../../../lib/server/payments/onepay.ts";

export async function GET(request: NextRequest) {
  const headers = { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" };
  const config = onePayConfig();
  if (!config) return new Response("responsecode=0&desc=unavailable", { status: 503, headers });
  const result = confirmedOnePayResult(request.nextUrl.searchParams, config);
  if (!result) return new Response("responsecode=0&desc=invalid", { headers });
  try {
    const accepted = await applyOnePayResult(result);
    return new Response(accepted ? "responsecode=1&desc=confirm-success" : "responsecode=0&desc=invalid", { headers });
  } catch {
    return new Response("responsecode=0&desc=retry", { status: 503, headers });
  }
}
