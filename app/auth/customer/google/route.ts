import { NextRequest, NextResponse } from "next/server";
import { createSupabaseRouteClient } from "../../../../lib/supabase/route-client.ts";
import { customerReturn } from "../../../../lib/supabase/customer-return.ts";

export async function GET(request: NextRequest) {
  const routeClient = createSupabaseRouteClient(request);
  const next = customerReturn(request.nextUrl.searchParams.get("next"));
  if (!routeClient) {
    return NextResponse.redirect(new URL("/dat-ve/dang-nhap?error=auth-config", request.url));
  }

  const callback = new URL("/auth/customer/callback", request.url);
  callback.searchParams.set("next", next);
  const { data, error } = await routeClient.client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) {
    return NextResponse.redirect(new URL("/dat-ve/dang-nhap?error=google", request.url));
  }
  return routeClient.applyCookies(NextResponse.redirect(data.url));
}
