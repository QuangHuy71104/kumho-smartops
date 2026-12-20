import { NextResponse } from "next/server";
import { requireManager } from "../../../../lib/supabase/server";
import { requireSameHostMutation } from "../../../../lib/work-center";
import { bookingPath } from "../../../../lib/booking-demo-path";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    await requireManager();
    const enabled = (await request.formData()).get("mode") === "view";
    if (enabled) await getWorkspacePool().query("SELECT ksops_practice.advance_clock()");
    const response = new NextResponse(null, {
      status: 303, headers: { location: bookingPath("/quan-tri"), "cache-control": "no-store" },
    });
    if (enabled) {
      response.cookies.set("ksops-practice", "view", {
        path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      });
    } else response.cookies.delete("ksops-practice");
    return response;
  } catch (error) {
    return errorProblemResponse(error);
  }
}
