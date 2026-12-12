import { z } from "zod";
import { SEAT_CODE } from "../../../../ve-xe/_lib/seat-layout";
import { BOOKING_CODE, ORDER_CODE } from "../../../../../lib/customer-orders";
import { MANAGED_TRIP_ID } from "../../../../../lib/server/db/managed-timetable";
import { bookingTransaction, changePassengerTrip } from "../../../../../lib/server/db/passenger-bookings";
import { readBoundedJson } from "../../../../../lib/server/http/json-body";
import { errorProblemResponse } from "../../../../../lib/server/http/problem";
import { getCurrentAppUser } from "../../../../../lib/supabase/server";
import { requireSameHostMutation } from "../../../../../lib/work-center";
import { ApplicationError } from "../../../../../modules/shared/application/errors";

const input = z.strictObject({
  id: z.string().regex(BOOKING_CODE), orderId: z.string().regex(ORDER_CODE),
  fromTripId: z.string().regex(MANAGED_TRIP_ID), tripId: z.string().regex(MANAGED_TRIP_ID),
  seats: z.array(z.string().regex(SEAT_CODE)).min(1).max(10),
  confirmedTotal: z.number().int().nonnegative().max(100_030_000),
  confirmedDeparture: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user || user.isGuest) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Đăng nhập tài khoản mua vé để đổi chuyến.");
    const parsed = input.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra thông tin chuyến và ghế mới.");
    await bookingTransaction((client) => changePassengerTrip(client, { ...parsed.data, userId: user.id }));
    return Response.json({ changed: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
