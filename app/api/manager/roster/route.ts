import { NextResponse } from "next/server";
import { requireManager } from "../../../../lib/supabase/server";
import { requireSameHostMutation } from "../../../../lib/work-center";
import { bookingPath } from "../../../../lib/booking-demo-path";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
import { getStaffPool } from "../../../../lib/server/db/staff-pool";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    await requireManager();
    const form = await request.formData();
    const trip = String(form.get("trip"));
    const replacement = String(form.get("driver") ?? "");
    if (!/^TRP-[A-Z0-9-]{5,20}$/.test(trip) || !replacement || replacement.length > 32)
      return new NextResponse("Thông tin phân công không hợp lệ.", { status: 400 });
    const result = await getStaffPool().query(
      "select ksops_practice.change_operating_driver($1,$2,$3,$4) as saved",
      [trip, String(form.get("previous")), String(form.get("attendance")), replacement === "auto" ? null : replacement],
    );
    const params = new URLSearchParams({ chuyen: trip });
    if (result.rows[0].saved) params.set("luu", "1");
    else params.set("loi", "Ca đã bắt đầu, phân công đã thay đổi hoặc tài xế không còn trống. Hãy kiểm tra lại lịch.");
    return new NextResponse(null, { status: 303, headers: { location: bookingPath("/quan-tri/van-hanh?" + params), "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
