import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createServerClient, DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { PORTAL_ROUTES } from "./lib/access-control.ts";
import { BOOKING_DEMO_PATH, bookingBasePath, bookingPath, LEGACY_BOOKING_DEMO_PATH, VNPAY_CALLBACK_PATH } from "./lib/booking-demo-path.ts";
import { getAuth0Client } from "./lib/server/auth/auth0-client.ts";
import { getServerConfig } from "./lib/server/config.ts";
import { getSupabasePublicConfig } from "./lib/supabase/config.ts";

async function refreshSupabaseSession(request: NextRequest) {
  const config = getSupabasePublicConfig();
  const pathname = request.nextUrl.pathname;
  const managerPage = pathname !== "/quan-tri/dang-nhap" && PORTAL_ROUTES.some(({ path }) => pathname === path || pathname.startsWith(`${path}/`));
  const loginRedirect = () => NextResponse.redirect(new URL(bookingPath("/quan-tri/dang-nhap"), request.url));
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
  // Include server actions and legacy workspace APIs, even if a stale tab submits a form.
  const internal = path.startsWith("/api/manager/") || path.startsWith("/api/v1/") ||
    request.headers.has("next-action") || PORTAL_ROUTES.some(({ path: root }) => path === root || path.startsWith(root + "/"));
  if (request.cookies.get("ksops-practice")?.value === "view" && internal &&
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      !["/api/manager/practice", "/api/manager/customers/phone-lookup", "/quan-tri/dang-nhap"].includes(path)) {
    const message = "Hãy trở về vận hành để thực hiện thao tác này. Bạn có thể đổi tài xế thực hành tại Vận hành chuyến.";
    return NextResponse.json({ message, detail: message }, { status: 403 });
  }
  if (!bookingBasePath) {
    if (path === BOOKING_DEMO_PATH || path.startsWith(`${BOOKING_DEMO_PATH}/`) ||
        path === `${VNPAY_CALLBACK_PATH}/ipn` || path === `${VNPAY_CALLBACK_PATH}/return` ||
        path === `${LEGACY_BOOKING_DEMO_PATH}${VNPAY_CALLBACK_PATH}/ipn`) return NextResponse.next();
    if (path === LEGACY_BOOKING_DEMO_PATH || path.startsWith(`${LEGACY_BOOKING_DEMO_PATH}/`)) {
      return redirectLegacyBooking(request);
    }
  }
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

function redirectLegacyBooking(request: NextRequest) {
  const destination = request.nextUrl.clone();
  destination.pathname = BOOKING_DEMO_PATH + destination.pathname.slice(LEGACY_BOOKING_DEMO_PATH.length);
  const response = NextResponse.redirect(destination, 307);
  response.headers.set("cache-control", "no-store");

  const ref = process.env.KUMHOGO_DEMO_PROJECT_REF;
  if (ref && /^[a-z]{20}$/u.test(ref)) {
    const cookieName = new RegExp(`^sb-${ref}-auth-token(?:\\.\\d+)?$`, "u");
    const cookies = request.cookies.getAll().filter(({ name }) => cookieName.test(name));
    const secure = destination.protocol === "https:";
    for (const { name, value } of cookies) {
      response.cookies.set(name, value, { ...DEFAULT_COOKIE_OPTIONS, path: BOOKING_DEMO_PATH, secure });
    }
    for (const { name } of cookies) {
      response.headers.append("set-cookie", `${name}=; Path=${LEGACY_BOOKING_DEMO_PATH}; Max-Age=0; SameSite=Lax${secure ? "; Secure" : ""}`);
    }
  }
  return response;
}

// Keep rolling sessions refreshed. Public chat handles its own request validation.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|api/customer/chatbot(?:/|$)).*)",
  ],
};
