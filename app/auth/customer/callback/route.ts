import { NextRequest, NextResponse } from "next/server";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { customerLoginHref, customerReturn } from "../../../../lib/supabase/customer-return.ts";

export async function GET(request: NextRequest) {
  const routeClient = createSupabaseRouteClient(request);
  const next = customerReturn(request.nextUrl.searchParams.get("next"));
  const code = request.nextUrl.searchParams.get("code");
  if (!routeClient || !code) {
    return NextResponse.redirect(new URL(customerLoginHref(next, "callback"), request.url));
  }
  const { error } = await routeClient.client.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(customerLoginHref(next, "callback"), request.url));
  }
  return routeClient.applyCookies(NextResponse.redirect(new URL(next, request.url)));
}
