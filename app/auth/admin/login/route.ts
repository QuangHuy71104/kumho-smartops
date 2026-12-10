import { NextRequest, NextResponse } from "next/server";
import { bookingPath } from "../../../../lib/booking-demo-path.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { profileRole } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
  } catch (error) {
    return errorProblemResponse(error);
  }
  const loginError = (reason: string) => {
    const url = new URL(bookingPath("/quan-tri/dang-nhap"), request.url);
    url.searchParams.set("error", reason);
    return NextResponse.redirect(url, 303);
  };
  const routeClient = createSupabaseRouteClient(request);
  if (!routeClient) {
    return loginError("auth-config");
  }
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || password.length < 8) {
    return loginError("credentials");
  }

  const { data, error } = await routeClient.client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return loginError("credentials");
  }
  if (await profileRole(data.user) !== "manager") {
    await routeClient.client.auth.signOut();
    return routeClient.applyCookies(loginError("forbidden"));
  }
  return routeClient.applyCookies(NextResponse.redirect(new URL(bookingPath("/quan-tri"), request.url), 303));
}
