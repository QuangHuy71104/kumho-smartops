import { NextRequest, NextResponse } from "next/server";
import { bookingPath } from "../../../../lib/booking-demo-path.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";

export async function POST(request: NextRequest) {
  const routeClient = createSupabaseRouteClient(request);
  if (routeClient) await routeClient.client.auth.signOut();
  const response = new NextResponse(null, { status: 303, headers: { location: bookingPath("/") } });
  return routeClient ? routeClient.applyCookies(response) : response;
}
