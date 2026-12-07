import { NextRequest, NextResponse } from "next/server";
import { BOOKING_DEMO_PATH, bookingPath } from "../../../../lib/booking-demo-path.ts";
import { ONLINE_GOOGLE_GRANT_COOKIE, ONLINE_GOOGLE_GRANT_PATH, ONLINE_GOOGLE_SESSION_COOKIE } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";

export async function POST(request: NextRequest) {
  const routeClient = createSupabaseRouteClient(request);
  if (routeClient) await routeClient.client.auth.signOut();
  const response = new NextResponse(null, { status: 303, headers: { location: bookingPath("/") } });
  response.cookies.set(ONLINE_GOOGLE_SESSION_COOKIE, "", { path: BOOKING_DEMO_PATH, maxAge: 0 });
  response.cookies.set(ONLINE_GOOGLE_GRANT_COOKIE, "", { path: ONLINE_GOOGLE_GRANT_PATH, maxAge: 0 });
  return routeClient ? routeClient.applyCookies(response) : response;
}
