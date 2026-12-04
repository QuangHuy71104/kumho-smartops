import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SEAT_CODE } from "../../../ve-xe/_lib/seat-layout.ts";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { bookingTransaction, insertBooking, lockBookableTrips, priceBooking } from "../../../../lib/server/db/passenger-bookings.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(7).max(32).refine((value) => (value.match(/\d/g)?.length ?? 0) >= 7),
  paymentMethod: z.enum(["Tiền mặt", "Chuyển khoản", "Thẻ ngân hàng", "Ví điện tử", "Chưa chọn"]),
  items: z.array(z.object({
    tripId: z.string().regex(/^TRP-[A-Z0-9-]{5,22}$/),
    seats: z.array(z.string().regex(SEAT_CODE)).min(1).max(10),
  })).min(1).max(5),
}).strict();

function orderId() {
  const stamp = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `KGO-${stamp}-${randomBytes(5).toString("hex").toUpperCase()}`;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để xem vé.");
    const code = request.nextUrl.searchParams.get("code")?.trim().toUpperCase() || null;
    if (code && !/^[A-Z0-9-]{1,48}$/u.test(code)) throw new ApplicationError("VALIDATION_FAILED", "Mã đơn chưa hợp lệ.");
    const result = await getWorkspacePool().query(
      `SELECT orders.id, orders.status, orders.payment_method, orders.total_amount, orders.created_at,
              COALESCE(json_agg(json_build_object(
                'tripId', items.trip_id, 'routeLabel', items.route_label,
                'date', items.service_date, 'departure', items.departure_time,
                'seats', items.seat_codes, 'lineTotal', items.line_total, 'status', booking.status
              ) ORDER BY items.id) FILTER (WHERE items.id IS NOT NULL), '[]') AS items
         FROM public.passenger_booking_orders AS orders
         LEFT JOIN public.passenger_booking_order_items AS items ON items.order_id = orders.id
         LEFT JOIN public.ticket_bookings AS booking ON booking.customer_order_id = orders.id AND booking.trip_id = items.trip_id
        WHERE orders.auth_user_id = $1 AND ($2::text IS NULL OR strpos(upper(orders.id), $2) > 0)
        GROUP BY orders.id
        ORDER BY orders.created_at DESC
        LIMIT 50`,
      [user.id, code],
    );
    return NextResponse.json({ orders: result.rows }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập Google trước khi đặt vé.");
    const parsed = checkoutSchema.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Thông tin hành khách hoặc giỏ vé chưa hợp lệ.");

    const uniqueTripIds = [...new Set(parsed.data.items.map((item) => item.tripId))];
    if (uniqueTripIds.length !== parsed.data.items.length) {
      throw new ApplicationError("VALIDATION_FAILED", "Mỗi chuyến chỉ được xuất hiện một lần trong giỏ vé.");
    }

    const order = await bookingTransaction(async (client) => {
      const trips = await lockBookableTrips(client, uniqueTripIds);
      const items = parsed.data.items.map(({ tripId, seats }) => priceBooking(trips.get(tripId), seats));
      const totalAmount = items.reduce((total, item) => total + item.lineTotal, 0);

      const id = orderId();
      await client.query(
        `INSERT INTO public.passenger_booking_orders
           (id, auth_user_id, customer_name, customer_phone, customer_email, payment_method, total_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, user.id, parsed.data.customerName, parsed.data.customerPhone, user.email,
          parsed.data.paymentMethod, totalAmount],
      );

      for (const [index, item] of items.entries()) {
        await client.query(
          `INSERT INTO public.passenger_booking_order_items
             (order_id, trip_id, route_label, service_date, departure_time, seat_codes, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [id, item.trip.id, item.trip.route_label, item.trip.service_date, item.trip.departure_time,
            item.seats, item.unitPrice, item.lineTotal],
        );
        await insertBooking(client, item, {
          customerName: parsed.data.customerName,
          customerPhone: parsed.data.customerPhone,
          paymentMethod: parsed.data.paymentMethod,
          bookingChannel: "Website",
          paymentStatus: "Chưa thanh toán",
        }, { userId: user.id, orderId: id, bookingId: `BK-${id.slice(4)}-${index + 1}` });
      }
      return { id, totalAmount, status: "Chờ thanh toán" };
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
