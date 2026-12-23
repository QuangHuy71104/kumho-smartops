import { eligibleOffers } from "../../../../lib/server/db/loyalty.ts";
import { bookingBasePath, isPracticeTrip } from "../../../../lib/booking-demo-path.ts";
import { saving } from "../../../../lib/transport-rules.ts";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SEAT_CODE } from "../../../ve-xe/_lib/seat-layout.ts";
import { purchaseHistory } from "../../../../lib/customer-orders.ts";
import { requestVNPayCustomerTickets } from "../../../../lib/server/payments/vnpay-customer-tickets.ts";
import { primaryVNPayCheckoutEnabled } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { readCounterOrders, readCustomerOrders } from "../../../../lib/server/db/customer-orders.ts";
import { bookingTransaction, insertBooking, lockBookableTrips, priceBooking } from "../../../../lib/server/db/passenger-bookings.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { customerNameInput, customerPhoneInput, requiredEmailInput, transferLocationFields, validTransferLocation } from "../../../../lib/server/http/passenger-booking-input.ts";
import { PROFILE_REQUIRED } from "../../../../lib/passenger-contact.ts";
import { readPassengerProfile } from "../../../../lib/server/db/passenger-profile.ts";
import { findGoogleCustomerIdentity } from "../../../../lib/server/db/customer-identity.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  customerName: customerNameInput,
  customerPhone: customerPhoneInput,
  paymentMethod: z.enum(["Tiền mặt", "Chuyển khoản", "Thẻ ngân hàng", "Ví điện tử", "Chưa chọn"]),
  offer: z.strictObject({code:z.string().regex(/^[A-Z0-9]{4,20}$/),total:z.number().int().positive()}).optional(),
  items: z.array(z.strictObject({
    tripId: z.string().regex(/^TRP-[A-Z0-9-]{5,22}$/),
    seats: z.array(z.string().regex(SEAT_CODE)).min(1).max(10),
    passenger:z.strictObject({name:customerNameInput,phone:customerPhoneInput}).optional(),
    ...transferLocationFields,
  }).refine(validTransferLocation, "Điểm trung chuyển cần có địa chỉ.")).min(1).max(5),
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
    const [local, counter, online] = await Promise.allSettled([
      readCustomerOrders({ userId: user.id }),
      !bookingBasePath ? readCounterOrders(user.id) : [],
      user.isGoogle && primaryVNPayCheckoutEnabled() ? requestVNPayCustomerTickets(user.id) : null,
    ]);
    const orders = purchaseHistory([
      ...(local.status === "fulfilled" ? local.value : []),
      ...(counter.status === "fulfilled" ? counter.value : []),
    ], online.status === "fulfilled" ? online.value?.orders ?? [] : [], code ?? "");
    const partial = [local, counter, online].some(source => source.status === "rejected");
    return NextResponse.json({ orders, partial }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập Google trước khi đặt vé.");
    if (!user.isGuest && (!(await readPassengerProfile(user.id, user.displayName))?.checkoutConfirmed || !requiredEmailInput.safeParse(user.email).success)) {
      throw new ApplicationError("INVALID_TRANSITION", PROFILE_REQUIRED);
    }
    const parsed = checkoutSchema.safeParse(await readBoundedJson(request));
    if (!parsed.success) {
      const issue = parsed.error.issues.find(({ path }) => path[0] === "customerName" || path[0] === "customerPhone");
      throw new ApplicationError("VALIDATION_FAILED", issue?.message ?? "Thông tin hành khách, trung chuyển hoặc giỏ vé chưa hợp lệ.");
    }

    const uniqueTripIds = [...new Set(parsed.data.items.map((item) => item.tripId))];
    if (uniqueTripIds.some(isPracticeTrip)) throw new ApplicationError("VALIDATION_FAILED", "Chuyến thực hành chỉ hỗ trợ VNPay Sandbox.");
    if (uniqueTripIds.length !== parsed.data.items.length) {
      throw new ApplicationError("VALIDATION_FAILED", "Mỗi chuyến chỉ được xuất hiện một lần trong giỏ vé.");
    }

    const order = await bookingTransaction(async (client) => {
      const customerProfileId = user.isGoogle ? await findGoogleCustomerIdentity(client, user.id) : null;
      const trips = await lockBookableTrips(client, uniqueTripIds);
      const items = parsed.data.items.map(({ tripId, seats, transferAddress, transferPoint }) =>
        priceBooking(trips.get(tripId), seats, transferAddress, transferPoint));
      const offer=parsed.data.offer;
      let saved=0;
      if(offer){
        if(bookingBasePath || user.isGuest || items.length!==1 || parsed.data.paymentMethod!=="Tiền mặt")
          throw new ApplicationError("VALIDATION_FAILED","Ưu đãi chỉ áp dụng cho một chuyến trả tại quầy.");
        const {offers:[active]}=await eligibleOffers(client,user.id,offer.code);
        if(!active) throw new ApplicationError("INVALID_TRANSITION","Ưu đãi đã hết lượt hoặc không còn hiệu lực.");
        const item=items[0];
        saved=saving(item.lineTotal-item.transferFee,item.seats.length,active);
        if(!saved||offer.total!==item.lineTotal-saved)throw new ApplicationError("INVALID_TRANSITION","Giá đã thay đổi. Vui lòng tải lại giỏ vé.");
        item.lineTotal-=saved;
        item.unitPrice-=saved/item.seats.length;
      }
      const totalAmount = items.reduce((total, item) => total + item.lineTotal, 0);

      const id = orderId();
      await client.query(
        `INSERT INTO public.passenger_booking_orders
           (id, auth_user_id, customer_name, customer_phone, customer_email, payment_method, total_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, user.id, parsed.data.customerName, parsed.data.customerPhone, user.email,
          parsed.data.paymentMethod, totalAmount],
      );

      if(offer)await client.query("INSERT INTO public.fare_redemptions(code,user_id,order_id,saved) VALUES($1,$2,$3,$4)",[offer.code,user.id,id,saved]);
      for (const [index, item] of items.entries()) {
        const passenger=parsed.data.items[index].passenger;
        await client.query(
          `INSERT INTO public.passenger_booking_order_items
             (order_id, trip_id, route_label, service_date, departure_time, seat_codes, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [id, item.trip.id, item.trip.route_label, item.trip.service_date, item.trip.departure_time,
            item.seats, item.unitPrice, item.lineTotal],
        );
        await insertBooking(client, item, {
          customerName: passenger?.name ?? parsed.data.customerName,
          customerPhone: passenger?.phone ?? parsed.data.customerPhone,
          customerEmail: user.email,
          paymentMethod: parsed.data.paymentMethod,
          bookingChannel: "Website",
          paymentStatus: "Chưa thanh toán",
        }, { userId: user.id, orderId: id, bookingId: `BK-${id.slice(4)}-${index + 1}` }, passenger ? null : customerProfileId);
      }
      return { id, totalAmount, status: "Chờ thanh toán" };
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
