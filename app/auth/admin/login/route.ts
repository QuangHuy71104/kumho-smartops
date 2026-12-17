import { NextRequest, NextResponse } from "next/server";
import { bookingPath } from "../../../../lib/booking-demo-path.ts";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { isStaffRole } from "../../../../lib/staff-access.ts";
import { profileRole } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
  } catch (error) {
    return errorProblemResponse(error);
  }
  const loginError = (reason: "auth-config" | "credentials" | "forbidden") =>
    new NextResponse(null, { status: 303, headers: { location: bookingPath(`/quan-tri/dang-nhap?error=${reason}`) } });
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
  if (!isStaffRole(await profileRole(data.user))) {
    await routeClient.client.auth.signOut();
    return routeClient.applyCookies(loginError("forbidden"));
  }
  return routeClient.applyCookies(new NextResponse(null, { status: 303, headers: { location: bookingPath("/quan-tri") } }));
}
