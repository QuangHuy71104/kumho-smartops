import { NextRequest, NextResponse } from "next/server";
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
  const routeClient = createSupabaseRouteClient(request);
  if (!routeClient) {
    return NextResponse.redirect(new URL("/quan-tri/dang-nhap?error=auth-config", request.url), 303);
  }
  const formData = await request.formData();
  const login = String(formData.get("email") ?? "").trim();
  const email = login.toLowerCase() === "admin" ? process.env.KUMHOGO_MANAGER_LOGIN_EMAIL?.trim() : login;
  const password = String(formData.get("password") ?? "");
  if (!email || password.length < 8) {
    return NextResponse.redirect(new URL("/quan-tri/dang-nhap?error=credentials", request.url), 303);
  }

  const { data, error } = await routeClient.client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return NextResponse.redirect(new URL("/quan-tri/dang-nhap?error=credentials", request.url), 303);
  }
  if (await profileRole(data.user) !== "manager") {
    await routeClient.client.auth.signOut();
    return routeClient.applyCookies(NextResponse.redirect(new URL("/quan-tri/dang-nhap?error=forbidden", request.url), 303));
  }
  return routeClient.applyCookies(NextResponse.redirect(new URL("/quan-tri", request.url), 303));
}
