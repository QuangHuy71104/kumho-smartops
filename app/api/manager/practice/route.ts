import { NextResponse } from "next/server";
import { requireManager } from "../../../../lib/supabase/server";
import { requireSameHostMutation } from "../../../../lib/work-center";
import { bookingPath } from "../../../../lib/booking-demo-path";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";
import { practiceSelected } from "../../../../lib/server/db/practice";
import { ApplicationError } from "../../../../modules/shared/application/errors";
import { isTravelDate } from "../../../dat-ve/_lib/booking-search";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    await requireManager();
    const form = await request.formData();
    const mode = form.get("mode");
    if (mode === "change-driver") {
      if (!(await practiceSelected())) throw new ApplicationError("FORBIDDEN", "Hãy mở lịch thực hành.");
      const trip = String(form.get("trip"));
      const replacement = String(form.get("driver") ?? "");
      if (!/^TRP-\d{8}-\d{2}$/.test(trip) || !replacement || replacement.length > 32)
        return new NextResponse("Thông tin phân công không hợp lệ.", { status: 400 });
      const result = await getWorkspacePool().query(
        "select ksops_practice.change_roster($1,$2,$3,$4) as saved",
        [trip, String(form.get("previous")), String(form.get("attendance")), replacement === "auto" ? null : replacement],
      );
      const params = new URLSearchParams({ chuyen: trip });
      if (result.rows[0].saved) params.set("luu", "1");
      else params.set("loi", "Ca đã bắt đầu, phân công đã thay đổi hoặc tài xế không còn trống. Hãy kiểm tra lại lịch.");
      return new NextResponse(null, { status: 303, headers: { location: bookingPath("/quan-tri/van-hanh?" + params), "cache-control": "no-store" } });
    }
    let destination = mode === "roster" ? "/quan-tri/van-hanh" : "/quan-tri";
    if (mode === "counter-trip") {
      const trip = String(form.get("trip"));
      if (!/^TRP-\d{8}-\d{2}$/.test(trip)) return new NextResponse(null, { status: 400 });
      destination = "/ve-xe/chuyen/" + trip;
      const route = String(form.get("tuyen"));
      const day = form.get("ngay");
      if (/^RT-[A-Z0-9-]+$/.test(route) && isTravelDate(day)) destination += "?" + new URLSearchParams({ tuyen: route, ngay: day });
    }
    const enabled = mode === "view" || mode === "roster" || mode === "counter-trip";
    if (!enabled && mode !== "off") return new NextResponse(null, { status: 400 });
    if (enabled) await getWorkspacePool().query("SELECT ksops_practice.advance_clock()");
    const response = new NextResponse(null, {
      status: 303, headers: { location: bookingPath(destination), "cache-control": "no-store" },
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
