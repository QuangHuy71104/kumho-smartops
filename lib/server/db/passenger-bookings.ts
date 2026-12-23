import { bookingBasePath, isPracticeTrip } from "../../booking-demo-path.ts";
import "server-only";

import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { cancellationDeadline, changeDeadline } from "../../customer-orders.ts";
import { TRANSFER_FEE } from "../../passenger-services.ts";
import type { MapPoint } from "../../passenger-contact.ts";
import type { BookingDetails } from "../../../app/ve-xe/_lib/ticket-data.ts";
import { seatLayout, seatPositions } from "../../../app/ve-xe/_lib/seat-layout.ts";
import { BOOKING_CUTOFF_MS, BOOKING_CUTOFF_MINUTES } from "../../../app/_lib/ticket-sale.ts";
import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
import type { PassengerBookingEdit } from "../http/passenger-booking-input.ts";
import { ONLINE_GOOGLE_EMAIL_SUFFIX } from "../payments/vnpay-google-session.ts";
import { getOrCreateCounterContact, lockCustomerRegistry } from "./customer-identity.ts";

type Trip = {
  id: string;
  service_date: string;
  departure_time: string;
  departure_at: number;
  seat_capacity: number;
  seat_layout: string;
  ticket_price: string;
  route_label: string;
};

export async function bookingTransaction<T>(run: (client: PoolClient) => Promise<T>) {
  const client = await getWorkspacePool().connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string }).code === "P4104") {
      throw new ApplicationError("INVALID_TRANSITION", "Còn ghế chưa kiểm tra hoặc kiện hàng chưa lên xe.");
    }
    if ((error as { code?: string }).code === "P4102") {
      throw new ApplicationError("INVALID_TRANSITION", "Chuyến này đã chốt đối soát.");
    }
    if ((error as { code?: string }).code === "P4103") {
      throw new ApplicationError("INVALID_TRANSITION", "Đơn đã dùng ưu đãi không hỗ trợ đổi chuyến hoặc điều chỉnh giá.");
    }
    if ((error as { code?: string }).code === "P4101") {
      throw new ApplicationError("INVALID_TRANSITION", "Vui lòng mở ca trong Sổ quỹ trước khi thu hoặc hoàn tiền mặt.");
    }
    if ((error as { code?: string }).code === "23505") {
      throw new ApplicationError("IDEMPOTENCY_CONFLICT", "Một ghế vừa được đặt. Vui lòng chọn lại.");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function lockBookableTrips(client: PoolClient, tripIds: string[]) {
  const result = await client.query<Trip>(
    `SELECT trips.id, trips.service_date::text AS service_date,
            to_char(trips.departure_time, 'HH24:MI') AS departure_time,
            (extract(epoch FROM ((trips.service_date + trips.departure_time) AT TIME ZONE $2)) * 1000)::float8 AS departure_at,
            trips.seat_capacity, trips.seat_layout, trips.ticket_price,
            routes.origin || ' → ' || routes.destination AS route_label
       FROM public.ticket_trips AS trips
       JOIN public.ticket_routes AS routes ON routes.id = trips.route_id
      WHERE trips.id = ANY($1::varchar[]) AND routes.status = 'active'
        AND trips.status IN ('scheduled', 'boarding')
        AND trips.published_at IS NOT NULL AND trips.sales_suspended_at IS NULL
        AND public.ticket_trip_crew_available(trips)
        ${bookingBasePath ? "" : "AND trips.crew_shift_id IS NOT NULL"}
      ORDER BY trips.id
      FOR UPDATE OF trips`,
    [tripIds, OPERATING_TIME_ZONE],
  );
  // Measure time after acquiring locks, including any wait behind another booking.
  if (result.rows.length) {
    const { rows: [clock] } = await client.query<{ checked_at: number }>(
      "SELECT (extract(epoch FROM clock_timestamp()) * 1000)::float8 AS checked_at",
    );
    if (result.rows.some((trip) => trip.departure_at - clock.checked_at <= BOOKING_CUTOFF_MS)) {
      throw new ApplicationError("INVALID_TRANSITION", `Chuyến đã đóng đặt vé. Vui lòng đặt trước giờ khởi hành ít nhất ${BOOKING_CUTOFF_MINUTES} phút.`);
    }
  }
  return new Map(result.rows.map((trip) => [trip.id, trip]));
}

export function priceBooking(trip: Trip | undefined, seats: string[], transferAddress?: string | null, transferPoint?: MapPoint | null) {
  if (!trip) throw new ApplicationError("NOT_FOUND", "Chuyến xe không còn nhận đặt chỗ.");
  if (new Set(seats).size !== seats.length) {
    throw new ApplicationError("VALIDATION_FAILED", "Danh sách ghế có ghế bị trùng.");
  }
  const validSeats = new Set(seatPositions(seatLayout(trip.seat_layout), trip.seat_capacity).map((seat) => seat.code));
  if (!seats.every((seat) => validSeats.has(seat))) {
    throw new ApplicationError("VALIDATION_FAILED", "Mã ghế không thuộc sơ đồ của chuyến xe.");
  }
  const unitPrice = Number(trip.ticket_price);
  const transferFee = transferAddress ? TRANSFER_FEE : 0;
  return { trip, seats, unitPrice, transferAddress: transferAddress ?? null, transferPoint: transferPoint ?? null,
    transferFee, lineTotal: unitPrice * seats.length + transferFee };
}

export async function insertBooking(
  client: PoolClient,
  item: ReturnType<typeof priceBooking>,
  details: BookingDetails,
  website?: { userId: string; orderId: string; bookingId: string },
  customerProfileId?: string | null,
) {
  const { trip, seats, unitPrice, lineTotal } = item;
  const id = website?.bookingId ?? `BK-${randomBytes(10).toString("hex").toUpperCase()}`;
  const parcelQuantity = details.parcelQuantity ?? 0;
  await client.query(
    `INSERT INTO public.ticket_bookings
       (id, trip_id, route_label, service_date, departure_time, total_amount, status,
        customer_name, customer_phone, booking_channel, payment_status, payment_method,
        customer_auth_user_id, customer_order_id, customer_email, transfer_address, transfer_fee,
        parcel_quantity, parcel_note, transfer_point, customer_profile_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'Đã giữ chỗ', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, now())`,
    [id, trip.id, trip.route_label, trip.service_date, trip.departure_time, lineTotal,
      details.customerName, details.customerPhone, details.bookingChannel, details.paymentStatus,
      details.paymentMethod, website?.userId ?? null, website?.orderId ?? null, details.customerEmail ?? "",
      item.transferAddress, item.transferFee, parcelQuantity, parcelQuantity > 0 ? details.parcelNote ?? "" : "", item.transferPoint,
      customerProfileId ?? null],
  );
  for (const seat of seats) {
    await client.query(
      "INSERT INTO public.trip_reserved_seats (trip_id, seat_code, reservation_type, booking_id) VALUES ($1, $2, 'booking', $3)",
      [trip.id, seat, id],
    );
    await client.query(
      "INSERT INTO public.booking_seats (booking_id, seat_code, unit_price) VALUES ($1, $2, $3)",
      [id, seat, unitPrice],
    );
  }
  return id;
}

export async function updateBookingCustomer(client: PoolClient, edit: PassengerBookingEdit, onlineOnly = false) {
  const changingContact = edit.customerName !== undefined && edit.customerPhone !== undefined;
  if (changingContact) await lockCustomerRegistry(client);
  const { rows: [booking] } = await client.query<{ customer_order_id: string | null; identity_locked: boolean }>(
    `SELECT ticket.customer_order_id, (ticket.customer_profile_id IS NOT NULL
          OR coalesce(account.identity_provider = 'google' OR right(account.email, length($3)) = $3, false)) AS identity_locked
       FROM public.ticket_bookings ticket
       LEFT JOIN public.app_user_profiles account ON account.auth_user_id = ticket.customer_auth_user_id
      WHERE ticket.id = $1 AND ($2::text IS NULL OR
        (ticket.customer_order_id IS NOT NULL AND right(account.email, length($2)) = $2))`,
    [edit.id, onlineOnly ? ONLINE_GOOGLE_EMAIL_SUFFIX : null, ONLINE_GOOGLE_EMAIL_SUFFIX],
  );
  if (!booking) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé.");
  if (booking.identity_locked && changingContact) {
    throw new ApplicationError("FORBIDDEN", "Thông tin liên hệ thuộc hồ sơ khách hàng. Hãy mở hồ sơ để kiểm tra quyền chỉnh sửa.");
  }
  const newContact = edit.customerName !== undefined && edit.customerPhone !== undefined && !booking.customer_order_id
    ? await getOrCreateCounterContact(client, { customerName: edit.customerName, customerPhone: edit.customerPhone, customerEmail: edit.customerEmail })
    : null;

  // The order lock comes before the ticket locks, as in payment and cancellation.
  const orderId = booking.customer_order_id;
  if (orderId) {
    await client.query(`UPDATE public.passenger_booking_orders
      SET customer_name = coalesce($2, customer_name), customer_phone = coalesce($3, customer_phone),
          customer_email = coalesce($4, customer_email), updated_at = now()
      WHERE id = $1`, [orderId, edit.customerName ?? null, edit.customerPhone ?? null, edit.customerEmail ?? null]);
  }
  const { rows: [current] } = await client.query<{ status: string; transfer_address: string | null }>(
    "SELECT status, transfer_address FROM public.ticket_bookings WHERE id = $1 FOR UPDATE", [edit.id],
  );
  if (current?.status !== "Đã giữ chỗ") throw new ApplicationError("INVALID_TRANSITION", "Chỉ có thể sửa vé đang giữ chỗ.");
  if (edit.transferAddress && !current.transfer_address) {
    throw new ApplicationError("INVALID_TRANSITION", "Vé này chưa đăng ký trung chuyển lúc đặt.");
  }
  await client.query(
    `UPDATE public.ticket_bookings
        SET customer_name = coalesce($3, customer_name), customer_phone = coalesce($4, customer_phone),
            customer_email = coalesce($5, customer_email), customer_profile_id = coalesce($11, customer_profile_id),
            transfer_address = CASE WHEN id = $1 THEN coalesce($6, transfer_address) ELSE transfer_address END,
            transfer_point = CASE WHEN id = $1 AND $6::text IS NOT NULL AND ($10 OR $6 IS DISTINCT FROM transfer_address)
              THEN $9 ELSE transfer_point END,
            parcel_quantity = CASE WHEN id = $1 THEN coalesce($7, parcel_quantity) ELSE parcel_quantity END,
            parcel_note = CASE WHEN id <> $1 THEN parcel_note WHEN coalesce($7, parcel_quantity) = 0 THEN ''
              ELSE coalesce($8, parcel_note) END,
            updated_at = now()
      WHERE id = $1 OR customer_order_id = $2`,
    [edit.id, orderId, newContact?.name.slice(0, 100) ?? edit.customerName ?? null, newContact?.phone ?? edit.customerPhone ?? null,
      newContact?.email ?? edit.customerEmail ?? null,
      edit.transferAddress ?? null, edit.parcelQuantity ?? null, edit.parcelNote ?? null, edit.transferPoint ?? null,
      edit.transferPoint !== undefined, newContact?.id ?? null],
  );
}

async function lockBookingOrder(client: PoolClient, id: string, customerId?: string) {
  const booking = await client.query<{ customer_order_id: string | null }>(
    `SELECT ticket.customer_order_id FROM public.ticket_bookings AS ticket
       LEFT JOIN public.passenger_booking_orders AS orders ON orders.id = ticket.customer_order_id
      WHERE ticket.id = $1 AND ($2::uuid IS NULL OR orders.auth_user_id = $2)`,
    [id, customerId ?? null],
  );
  if (!booking.rows[0]) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé.");
  const orderId = booking.rows[0].customer_order_id;
  if (orderId) {
    if(!bookingBasePath && !customerId){
      const {rows:[access]}=await client.query("SELECT CASE WHEN current_user='ksops_branch' THEN public.ksops_whole_order($1) ELSE true END AS allowed",[orderId]);
      if(!access.allowed) throw new ApplicationError("FORBIDDEN","Đơn liên chi nhánh cần quản lý tổng xử lý.");
    }
    await client.query("SELECT id FROM public.passenger_booking_orders WHERE id = $1 FOR UPDATE", [orderId]);
    const { rowCount } = await client.query(
      `SELECT 1 FROM public.passenger_order_payments WHERE order_id = $1 AND status IN ('pending', 'review')
       AND (mode <> 'demo' OR expires_at > clock_timestamp()) LIMIT 1`,
      [orderId],
    );
    if (rowCount) throw new ApplicationError("INVALID_TRANSITION", "Đơn đang chờ đối soát giao dịch QR.");
  }
  return orderId;
}

export async function changePassengerTrip(client: PoolClient, input: {
  id: string; orderId: string; userId: string; fromTripId: string; tripId: string; seats: string[];
  confirmedTotal: number; confirmedDeparture: number;
}) {
  const orderId = await lockBookingOrder(client, input.id, input.userId);
  if (orderId !== input.orderId) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé trong đơn này.");
  const { rows: [order] } = await client.query<{ status: string; automatic_slot: string | null }>(
    "SELECT status, automatic_slot FROM public.passenger_booking_orders WHERE id = $1",
    [orderId],
  );
  if (!order || order.status === "Đã hủy" || order.automatic_slot) {
    throw new ApplicationError("INVALID_TRANSITION", "Đơn này không thể đổi chuyến.");
  }
  const { rows: [old] } = await client.query<{
    trip_id: string; route_id: string; cancelled: boolean; status: string; departure: number; payment_status: string;
    total_amount: string; transfer_address: string | null; transfer_point: MapPoint | null;
    old_seats: string[]; checked_in: boolean;
  }>(`SELECT ticket.trip_id, trip.route_id, trip.status = 'cancelled' AS cancelled, ticket.status, ticket.payment_status,
          (extract(epoch FROM ((ticket.service_date + ticket.departure_time) AT TIME ZONE $2)) * 1000)::float8 AS departure,
          ticket.total_amount, ticket.transfer_address, ticket.transfer_point,
          ARRAY(SELECT seat_code FROM public.booking_seats WHERE booking_id = ticket.id ORDER BY seat_code) AS old_seats,
          EXISTS (SELECT 1 FROM public.booking_seats WHERE booking_id = ticket.id AND checked_in_at IS NOT NULL) AS checked_in
       FROM public.ticket_bookings AS ticket JOIN public.ticket_trips AS trip ON trip.id = ticket.trip_id
       WHERE ticket.id = $1 FOR UPDATE OF ticket`, [input.id, OPERATING_TIME_ZONE]);
  if (!old || old.status !== "Đã giữ chỗ" || old.checked_in ||
      old.trip_id !== input.fromTripId || old.trip_id === input.tripId || old.old_seats.length !== input.seats.length) {
    throw new ApplicationError("INVALID_TRANSITION", "Vé vừa thay đổi, đã lên xe hoặc số ghế mới không khớp.");
  }
  const reserved = await client.query("SELECT 1 FROM public.trip_reserved_seats WHERE booking_id = $1", [input.id]);
  if (reserved.rowCount !== old.old_seats.length) {
    throw new ApplicationError("INVALID_TRANSITION", "Chỗ của vé cũ đã hết hiệu lực.");
  }
  if (isPracticeTrip(input.tripId)) throw new ApplicationError("INVALID_TRANSITION", "Hãy chọn chuyến cùng loại với vé đã mua.");
  const trips = await lockBookableTrips(client, [input.tripId]);
  const item = priceBooking(trips.get(input.tripId), input.seats, old.transfer_address, old.transfer_point);
  const { rows: [target] } = await client.query<{ route_id: string }>("SELECT route_id FROM public.ticket_trips WHERE id = $1", [input.tripId]);
  if (old.route_id !== target.route_id) throw new ApplicationError("VALIDATION_FAILED", "Hãy chọn chuyến trên cùng tuyến.");
  if (!old.cancelled && Date.now() > changeDeadline(old.departure, old.payment_status)) {
    throw new ApplicationError("INVALID_TRANSITION", "Vé đã quá hạn đổi trực tuyến. Hãy liên hệ hỗ trợ.");
  }
  const duplicate = await client.query("SELECT 1 FROM public.ticket_bookings WHERE customer_order_id = $1 AND trip_id = $2", [orderId, input.tripId]);
  if (duplicate.rowCount) throw new ApplicationError("INVALID_TRANSITION", "Đơn đã có vé cho chuyến này.");
  const previousTotal = Number(old.total_amount);
  if (item.lineTotal !== input.confirmedTotal || item.trip.departure_at !== input.confirmedDeparture) {
    throw new ApplicationError("INVALID_TRANSITION", "Giá hoặc giờ khởi hành đã thay đổi. Kiểm tra lại trước khi xác nhận.");
  }
  if (old.payment_status === "Đã thanh toán" && item.lineTotal !== previousTotal) {
    throw new ApplicationError("INVALID_TRANSITION", "Vé đã thanh toán có chênh lệch giá. Liên hệ hỗ trợ để được đối soát.");
  }
  const updated = await client.query(`UPDATE public.passenger_booking_order_items
       SET trip_id = $3, route_label = $4, service_date = $5, departure_time = $6, seat_codes = $7,
           unit_price = $8, line_total = $9 WHERE order_id = $1 AND trip_id = $2`,
    [orderId, old.trip_id, input.tripId, item.trip.route_label, item.trip.service_date, item.trip.departure_time,
      input.seats, item.unitPrice, item.lineTotal]);
  if (updated.rowCount !== 1) throw new ApplicationError("INVALID_TRANSITION", "Không tìm thấy thông tin chỗ trong đơn.");

  await client.query("DELETE FROM public.trip_reserved_seats WHERE booking_id = $1", [input.id]);
  await client.query("DELETE FROM public.booking_seats WHERE booking_id = $1", [input.id]);
  for (const seat of input.seats) {
    await client.query("INSERT INTO public.booking_seats (booking_id, seat_code, unit_price) VALUES ($1, $2, $3)",
      [input.id, seat, item.unitPrice]);
    await client.query("INSERT INTO public.trip_reserved_seats (trip_id, seat_code, reservation_type, booking_id) VALUES ($1, $2, 'booking', $3)",
      [input.tripId, seat, input.id]);
  }
  await client.query(`UPDATE public.ticket_bookings SET trip_id = $2, route_label = $3, service_date = $4,
       departure_time = $5, total_amount = $6, updated_at = now() WHERE id = $1`,
    [input.id, input.tripId, item.trip.route_label, item.trip.service_date, item.trip.departure_time, item.lineTotal]);
  await client.query("UPDATE public.passenger_booking_orders SET total_amount = total_amount + $2, updated_at = now() WHERE id = $1",
    [orderId, item.lineTotal - previousTotal]);
  await client.query(`INSERT INTO public.passenger_ticket_changes
    (booking_id, old_trip_id, new_trip_id, old_seats, new_seats, old_total, new_total, changed_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [input.id, old.trip_id, input.tripId, old.old_seats, input.seats, previousTotal, item.lineTotal, input.userId]);
}

async function updateOrderStatus(client: PoolClient, orderId: string | null) {
  if (!orderId) return;
  await client.query(
    `UPDATE public.passenger_booking_orders SET status = (
       SELECT CASE
         WHEN count(*) = 0 THEN 'Đã hủy'
         WHEN bool_and(payment_status = 'Đã thanh toán') THEN 'Đã xác nhận'
         ELSE 'Chờ thanh toán'
       END FROM public.ticket_bookings WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ'
     ), updated_at = now() WHERE id = $1`,
    [orderId],
  );
}

export async function cancelBooking(client: PoolClient, id: string, customerId?: string) {
  const orderId = await lockBookingOrder(client, id, customerId);
  const { rowCount: checkedIn } = await client.query(
    "SELECT 1 FROM public.booking_seats WHERE booking_id = $1 AND checked_in_at IS NOT NULL LIMIT 1", [id],
  );
  if (checkedIn) throw new ApplicationError("INVALID_TRANSITION", "Vé có ghế đã xác nhận lên xe.");
  if (customerId) {
    const { rows: [booking] } = await client.query<{ status: string; payment_status: string; departure_at: number; checked_at: number }>(
      `SELECT status, payment_status,
              (extract(epoch FROM ((service_date + departure_time) AT TIME ZONE $2)) * 1000)::float8 AS departure_at,
              (extract(epoch FROM clock_timestamp()) * 1000)::float8 AS checked_at
         FROM public.ticket_bookings WHERE id = $1`, [id, OPERATING_TIME_ZONE],
    );
    if (booking.status === "Đã hủy") return;
    if (booking.checked_at > cancellationDeadline(booking.departure_at, booking.payment_status)) {
      throw new ApplicationError("INVALID_TRANSITION", "Vé đã qua hạn tự hủy. Vui lòng liên hệ hỗ trợ.");
    }
  }
  await client.query(`UPDATE public.ticket_bookings SET status = 'Đã hủy', updated_at = now(),
    refund_status = CASE WHEN payment_status = 'Đã thanh toán' AND total_amount > 0
                        THEN 'pending' ELSE NULL END
    WHERE id = $1 AND status <> 'Đã hủy'`, [id]);
  await client.query("DELETE FROM public.trip_reserved_seats WHERE booking_id = $1", [id]);
  await updateOrderStatus(client, orderId);
}

export async function recordTicketRefund(client: PoolClient, id: string, managerId: string, amount: number, reference: string) {
  const updated = await client.query(
    `UPDATE public.ticket_bookings
        SET refund_status = 'refunded', refund_amount = $2, refund_reference = $3,
            refunded_at = now(), ${bookingBasePath ? "primary_refunded_by" : "refunded_by"} = $4, updated_at = now()
      WHERE id = $1 AND status = 'Đã hủy' AND payment_status = 'Đã thanh toán'
        AND refund_status = 'pending' AND $2::bigint > 0 AND $2 <= total_amount`,
    [id, amount, reference, managerId],
  );
  if (!updated.rowCount) throw new ApplicationError("INVALID_TRANSITION", "Kiểm tra trạng thái vé và số tiền thực tế đã hoàn.");
}

export async function recordBookingPayment(client: PoolClient, id: string, cashAmount?: number) {
  const orderId = await lockBookingOrder(client, id);
  const { rows: [booking] } = await client.query<{ payment_method: string; status: string; hold_expired: boolean }>(
    `SELECT booking.payment_method, booking.status, coalesce(purchase.hold_expires_at <= clock_timestamp()
      AND booking.payment_status = 'Chưa thanh toán', false) AS hold_expired
      FROM public.ticket_bookings booking
      LEFT JOIN public.passenger_booking_orders purchase ON purchase.id = booking.customer_order_id
      WHERE booking.id = $1 FOR UPDATE OF booking`,
    [id],
  );
  if (booking?.hold_expired) throw new ApplicationError("INVALID_TRANSITION", "Vé đã hết thời gian giữ chỗ.");
  if (booking?.status !== "Đã giữ chỗ") throw new ApplicationError("INVALID_TRANSITION", "Vé đã hủy không thể ghi nhận thanh toán.");
  if (orderId && booking.payment_method === "Tiền mặt") {
    const { rows: [summary] } = await client.query<{ due: string | null }>(
      `SELECT sum(total_amount)::text AS due FROM public.ticket_bookings
        WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ' AND payment_status = 'Chưa thanh toán'`, [orderId],
    );
    if (summary.due !== String(cashAmount)) {
      throw new ApplicationError("INVALID_TRANSITION", "Số tiền cần thu đã thay đổi. Hãy tải lại đơn trước khi xác nhận.");
    }
    await client.query(`UPDATE public.ticket_bookings SET payment_method = 'Tiền mặt', payment_status = 'Đã thanh toán', updated_at = now()
      WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ' AND payment_status = 'Chưa thanh toán'`, [orderId]);
  } else {
    if (cashAmount !== undefined) throw new ApplicationError("INVALID_TRANSITION", "Đơn đã đổi phương thức thanh toán.");
    await client.query("UPDATE public.ticket_bookings SET payment_status = 'Đã thanh toán', updated_at = now() WHERE id = $1", [id]);
  }
  await updateOrderStatus(client, orderId);
}
