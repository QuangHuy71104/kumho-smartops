import { bookingBasePath } from "../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../lib/demo-payments.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";
import { onlineGoogleEmail, ONLINE_GOOGLE_EMAIL_SUFFIX } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { scanSeat } from "../../../../lib/server/db/boarding-passes.ts";
import { bookingTransaction, cancelBooking, recordTicketRefund, updateBookingCustomer } from "../../../../lib/server/db/passenger-bookings.ts";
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
    const command = parsed.data;
    if (command.action === "boarding") {
      const ticket = await bookingTransaction(client => scanSeat(client, command.token, command.actor, command.activate));
      return Response.json({ ticket }, { headers });
    }
    await bookingTransaction(async (client) => {
      if (command.action === "edit-customer") return updateBookingCustomer(client, command, true);
      if (command.action === "cancel-own") {
        const { rows: [user] } = await client.query("SELECT id FROM auth.users WHERE email=$1", [onlineGoogleEmail(command.owner)]);
        if (!user) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé VNPay.");
        return cancelBooking(client, command.id, user.id);
      }
      const eligible = await client.query(
        `SELECT b.status FROM public.ticket_bookings b
         JOIN public.passenger_booking_orders o ON o.id=b.customer_order_id AND o.auth_user_id=b.customer_auth_user_id
         JOIN public.app_user_profiles a ON a.auth_user_id=o.auth_user_id
         WHERE b.id=$1 AND o.automatic_slot IS NULL AND right(a.email,length($2))=$2 FOR UPDATE OF o`,
        [command.id, ONLINE_GOOGLE_EMAIL_SUFFIX],
      );
      if (!eligible.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé VNPay.");
      if (command.action === "record-refund") {
        return recordTicketRefund(client, command.id, command.actor, command.amount, command.reference);
      }
      if (eligible.rows[0].status === "Đã hủy") return;
      await cancelBooking(client, command.id);
      await client.query("UPDATE public.ticket_bookings SET primary_cancelled_by=$2 WHERE id=$1 AND primary_cancelled_by IS NULL",
        [command.id, command.actor]);
    });
    return new Response(null, { status: 204, headers });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
