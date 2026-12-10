import { NextRequest, NextResponse } from "next/server";
import { bookingPath } from "../../../../lib/booking-demo-path.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const routeClient = createSupabaseRouteClient(request);
    if (routeClient) await routeClient.client.auth.signOut({ scope: "local" });
    const response = NextResponse.redirect(new URL(bookingPath("/"), request.url), 303);
    return routeClient ? routeClient.applyCookies(response) : response;
  } catch (error) {
    return errorProblemResponse(error);
  }
}
