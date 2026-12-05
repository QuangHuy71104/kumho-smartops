import { z } from "zod";
import { tripSaleState } from "../../../_lib/ticket-sale.ts";
import { SEAT_CODE } from "../../../ve-xe/_lib/seat-layout.ts";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "../../../ve-xe/_lib/ticket-data.ts";
import { bookingTransaction, cancelBooking, insertBooking, lockBookableTrips, priceBooking, recordBookingPayment, recordTicketRefund } from "../../../../lib/server/db/passenger-bookings.ts";
import { readBookings, readTicketCatalog } from "../../../../lib/server/db/relational-workspace-state.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const counterBooking = z.strictObject({
  tripId: z.string().regex(/^TRP-[A-Z0-9-]{5,22}$/),
  seats: z.array(z.string().regex(SEAT_CODE)).min(1).max(10),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().max(32).refine((phone) => (phone.match(/\d/g)?.length ?? 0) >= 7),
  bookingChannel: z.enum(["Tại quầy", "Điện thoại", "Đại lý"]),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  paymentMethod: z.enum(PAYMENT_METHODS),
});

export async function GET() {
  try {
    await requireManager();
    const [catalog, bookings] = await Promise.all([readTicketCatalog(), readBookings()]);
    const now = Date.now();
    const trips = catalog.trips.filter((trip) => tripSaleState(trip, now) === "open");
    return Response.json({ ...catalog, trips, bookings }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireManager();
    requireSameHostMutation(request);
    const result = counterBooking.safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Thông tin đặt chỗ không hợp lệ.");
    const { tripId, seats, ...details } = result.data;
    const id = await bookingTransaction(async (client) => {
      const trips = await lockBookableTrips(client, [tripId]);
      return insertBooking(client, priceBooking(trips.get(tripId), seats), details);
    });
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const manager = await requireManager();
    requireSameHostMutation(request);
    const idSchema = z.string().regex(/^[A-Z0-9-]{1,32}$/);
    const result = z.discriminatedUnion("action", [
      z.strictObject({ id: idSchema, action: z.literal("cancel") }),
      z.strictObject({ id: idSchema, action: z.literal("record-payment"), cashAmount: z.number().int().nonnegative().optional() }),
      z.strictObject({ id: idSchema, action: z.literal("record-refund"), amount: z.number().int().positive(), reference: z.string().trim().min(2).max(100) }),
    ]).safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Mã vé không hợp lệ.");
    const command = result.data;
    await bookingTransaction((client) => {
      if (command.action === "record-refund") return recordTicketRefund(client, command.id, manager.id, command.amount, command.reference);
      if (command.action === "record-payment") return recordBookingPayment(client, command.id, command.cashAmount);
      return cancelBooking(client, command.id);
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
