import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { PORTAL_ROUTES } from "./lib/access-control.ts";
import { BOOKING_DEMO_PATH, bookingBasePath } from "./lib/booking-demo-path.ts";
import { getAuth0Client } from "./lib/server/auth/auth0-client.ts";
import { getServerConfig } from "./lib/server/config.ts";
import { getSupabasePublicConfig } from "./lib/supabase/config.ts";

async function refreshSupabaseSession(request: NextRequest) {
  const config = getSupabasePublicConfig();
  const managerPage = PORTAL_ROUTES.some(({ path }) => path === request.nextUrl.pathname);
  const loginRedirect = () => NextResponse.redirect(new URL("/quan-tri/dang-nhap", request.url));
  if (!config) return managerPage ? loginRedirect() : NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookieOptions: { path: bookingBasePath || "/" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (managerPage && !data?.claims) {
    const redirect = loginRedirect();
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!bookingBasePath && (path === BOOKING_DEMO_PATH || path.startsWith(`${BOOKING_DEMO_PATH}/`))) return NextResponse.next();
  const serverConfig = getServerConfig();
  if (serverConfig.mode === "demo") return refreshSupabaseSession(request);
  if (["/auth/login", "/auth/logout", "/auth/callback", "/auth/profile", "/auth/access-token", "/auth/backchannel-logout"].includes(path)) {
    return getAuth0Client().middleware(request);
  }
  const auth0Response = await getAuth0Client().middleware(request);
  if (!auth0Response.headers.has("x-middleware-next")) return auth0Response;
  const response = await refreshSupabaseSession(request);
  for (const cookie of auth0Response.cookies.getAll()) response.cookies.set(cookie);
  return response;
}

// Auth0 requires a broad matcher so rolling sessions can be refreshed reliably.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
