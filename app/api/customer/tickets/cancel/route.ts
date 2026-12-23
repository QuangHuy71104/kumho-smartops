import { z } from "zod";
import { BOOKING_CODE } from "../../../../../lib/customer-orders.ts";
import { bookingTransaction, cancelBooking } from "../../../../../lib/server/db/passenger-bookings.ts";
import { requestVNPayBookings } from "../../../../../lib/server/payments/vnpay-manager-bookings.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../modules/shared/application/errors.ts";

const cancellation = z.strictObject({ bookingId: z.string().regex(BOOKING_CODE), viaVNPaySession: z.boolean().optional() });

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để hủy vé.");
    const parsed = cancellation.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Mã vé không hợp lệ.");
    if (parsed.data.viaVNPaySession) {
      await requestVNPayBookings({ action: "cancel-own", owner: user.id, id: parsed.data.bookingId });
    } else await bookingTransaction((client) => cancelBooking(client, parsed.data.bookingId, user.id));
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
