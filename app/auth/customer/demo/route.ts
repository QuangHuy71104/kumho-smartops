import { NextRequest, NextResponse } from "next/server";
import { bookingPath } from "../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../lib/demo-payments.ts";
import { customerLoginHref, customerReturn } from "../../../../lib/supabase/customer-return.ts";
import { createSupabaseServerClient, getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";

export async function POST(request: NextRequest) {
  if (!demoPaymentsEnabled()) return new Response(null, { status: 404 });
  const next = customerReturn(request.nextUrl.searchParams.get("next"));
  try {
    requireSameHostMutation(request);
    if (!await getCurrentAppUser()) {
      const supabase = await createSupabaseServerClient();
      const result = await supabase?.auth.signInAnonymously({ options: { data: { full_name: "Khách dùng thử" } } });
      if (!result?.data.session) throw new Error("Demo session unavailable");
    }
    return new NextResponse(null, { status: 303, headers: { location: bookingPath(next) } });
  } catch {
    return new NextResponse(null, { status: 303, headers: { location: bookingPath(customerLoginHref(next, "auth-config")) } });
  }
}
