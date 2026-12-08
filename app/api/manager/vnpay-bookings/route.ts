import { bookingBasePath } from "../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../lib/demo-payments.ts";
import { bookingTransaction, updateBookingCustomer } from "../../../../lib/server/db/passenger-bookings.ts";
import { readBookings } from "../../../../lib/server/db/relational-workspace-state.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../lib/server/http/problem.ts";
import { isVNPayManagerRequest, VNPayManagerRequest } from "../../../../lib/server/payments/vnpay-manager-bookings.ts";

export async function POST(request: Request) {
  try {
    if (!bookingBasePath || !demoPaymentsEnabled()) {
      throw new HttpProblem({ status: 404, code: "VNPAY_BOOKINGS_NOT_FOUND" });
    }
    const body = await readBoundedJson(request);
    if (!isVNPayManagerRequest(request, body)) throw new HttpProblem({ status: 403, code: "VNPAY_BOOKINGS_FORBIDDEN" });
    const parsed = VNPayManagerRequest.safeParse(body);
    if (!parsed.success) throw new HttpProblem({ status: 422, code: "VNPAY_BOOKINGS_INVALID" });
    const headers = { "cache-control": "no-store" };
    if (parsed.data.action === "list") {
      return Response.json({ bookings: await readBookings(undefined, true) }, { headers });
    }
    const edit = parsed.data;
    await bookingTransaction((client) => updateBookingCustomer(client, edit, true));
    return new Response(null, { status: 204, headers });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
