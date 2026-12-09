import { NextRequest, NextResponse } from "next/server";
import { BOOKING_DEMO_PATH } from "../../../../lib/booking-demo-path.ts";
import { readPassengerProfile } from "../../../../lib/server/db/passenger-profile.ts";
import { ONLINE_GOOGLE_GRANT_COOKIE, ONLINE_GOOGLE_GRANT_PATH, ONLINE_GOOGLE_SESSION_COOKIE } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { customerLoginHref, customerReturn, profileSetupHref } from "../../../../lib/supabase/customer-return.ts";

export async function GET(request: NextRequest) {
  const routeClient = createSupabaseRouteClient(request);
  const next = customerReturn(request.nextUrl.searchParams.get("next"));
  const code = request.nextUrl.searchParams.get("code");
  if (!routeClient || !code) {
    return NextResponse.redirect(new URL(customerLoginHref(next, "callback"), request.url));
  }
  const { data, error } = await routeClient.client.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(customerLoginHref(next, "callback"), request.url));
  }
  const user = data.user;
  const google = user?.app_metadata.provider === "google" || user?.identities?.some(({ provider }) => provider === "google");
  const profile = google && user ? await readPassengerProfile(user.id, "").catch(() => null) : null;
  const target = google && !profile?.checkoutConfirmed ? profileSetupHref(next) : next;
  const response = NextResponse.redirect(new URL(target, request.url));
  response.cookies.set(ONLINE_GOOGLE_SESSION_COOKIE, "", { path: BOOKING_DEMO_PATH, maxAge: 0 });
  response.cookies.set(ONLINE_GOOGLE_GRANT_COOKIE, "", { path: ONLINE_GOOGLE_GRANT_PATH, maxAge: 0 });
  return routeClient.applyCookies(response);
}
