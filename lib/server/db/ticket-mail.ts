import type { Pool } from "pg";
import QRCode from "qrcode";
import { boardingCode } from "../../boarding-pass.ts";

const labels = {
  paid: "Đã thanh toán vé",
  changed: "Thay đổi hành trình",
  cancelled: "Xác nhận hủy vé",
  refund: "Đã ghi nhận hoàn tiền",
  reminder: "Sắp đến giờ khởi hành",
};
type Ticket = {
  id: string;
  event: keyof typeof labels;
  email: string;
  booking_id: string;
  route_label: string;
  departure: string;
  pickup_point: string;
  amount: string;
  seats: { seat: string; token: string }[];
  paid: boolean;
};
export async function ticketMessage(row: Ticket) {
  const active = row.event !== "cancelled" && row.event !== "refund";
  const attach = active && row.paid && row.event !== "reminder";
  const seats = row.seats ?? [];
  const attachments = attach
    ? await Promise.all(
        seats.map(async ({ seat, token }) => ({
          filename: "ve-" + seat + ".png",
          content: (await QRCode.toBuffer(boardingCode(token), { width: 420, margin: 4 })).toString("base64"),
        })),
      )
    : [];
  const text = [
    labels[row.event] + " · " + row.booking_id,
    row.route_label,
    "Khởi hành lúc " + row.departure + " (giờ Việt Nam)",
    active ? "Điểm đón: " + row.pickup_point : "",
    active && seats.length ? "Ghế: " + seats.map((item) => item.seat).join(", ") : "",
    row.event === "refund" ? "Số tiền hoàn: " + Number(row.amount).toLocaleString("vi-VN") + " đ" : "",
    attachments.length ? "Mỗi ảnh đính kèm là mã lên xe của một ghế. Chỉ đưa mã cho hành khách tương ứng." : "",
    "Kiểm tra thông tin mới nhất trong Vé của tôi tại https://kumho-smartops.vercel.app/ve-cua-toi",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    to: [row.email],
    subject: "KumhoGo · " + labels[row.event] + " · " + row.booking_id,
    text,
    ...(attachments.length ? { attachments } : {}),
  };
}

export async function deliverTickets(db: Pool, from: string, key: string) {
  await db.query(`INSERT INTO public.ticket_mail (booking_id,event,trip_id)
 SELECT b.id,'reminder',b.trip_id FROM public.ticket_bookings b
 JOIN public.passenger_booking_orders o ON o.id=b.customer_order_id AND o.auth_user_id=b.customer_auth_user_id
 JOIN public.ticket_trips t ON t.id=b.trip_id
 WHERE b.status='Đã giữ chỗ' AND b.payment_status='Đã thanh toán' AND o.automatic_slot IS NULL
 AND t.published_at IS NOT NULL AND t.status IN ('scheduled','boarding')
 AND (t.service_date+t.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' BETWEEN now()+interval '10 minutes' AND now()+interval '2 hours'
 AND NOT EXISTS(SELECT FROM public.ticket_mail m WHERE m.booking_id=b.id AND m.trip_id=b.trip_id AND m.event IN ('paid','changed') AND m.created_at>now()-interval '2 hours')
 ON CONFLICT DO NOTHING`);
  const batch = await db.query<{ id: string }>(`WITH ready AS (
 SELECT id FROM public.ticket_mail WHERE delivered_at IS NULL AND skipped_at IS NULL AND next_at<=now() AND attempts<8
 ORDER BY next_at,id LIMIT 5 FOR UPDATE SKIP LOCKED)
 UPDATE public.ticket_mail m SET attempts=attempts+1,next_at=now()+interval '5 minutes' FROM ready WHERE m.id=ready.id RETURNING m.id`);
  let sent = 0,
    failed = 0;
  for (const { id } of batch.rows) {
    const {
      rows: [row],
    } = await db.query<Ticket>(
      `SELECT m.id,m.event,p.email,b.id AS booking_id,b.route_label,
 to_char(t.service_date+t.departure_time,'HH24:MI DD/MM/YYYY') AS departure,t.pickup_point,b.refund_amount AS amount,
 b.payment_status='Đã thanh toán' AS paid,
 (SELECT json_agg(json_build_object('seat',s.seat_code,'token',s.boarding_token) ORDER BY s.seat_code)
 FROM public.booking_seats s WHERE s.booking_id=b.id AND s.absent_at IS NULL AND s.checked_in_at IS NULL) seats
 FROM public.ticket_mail m JOIN public.ticket_bookings b ON b.id=m.booking_id AND b.trip_id=m.trip_id
 JOIN public.ticket_trips t ON t.id=b.trip_id JOIN public.passenger_booking_orders o ON o.id=b.customer_order_id
 JOIN public.app_user_profiles p ON p.auth_user_id=b.customer_auth_user_id AND o.auth_user_id=p.auth_user_id
 WHERE m.id=$1 AND o.automatic_slot IS NULL AND p.identity_provider='google' AND p.email<>''
 AND m.created_at>now()-interval '23 hours' AND CASE m.event
 WHEN 'refund' THEN b.refund_status='refunded'
 WHEN 'cancelled' THEN b.status='Đã hủy'
 ELSE b.status='Đã giữ chỗ' AND t.status IN ('scheduled','boarding')
 AND (t.service_date+t.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now()
 AND (m.event='changed' OR b.payment_status='Đã thanh toán') END`,
      [id],
    );
    if (!row) {
      await db.query("UPDATE public.ticket_mail SET skipped_at=now() WHERE id=$1", [id]);
      continue;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "Idempotency-Key": "ksops-ticket-" + id,
      },
      body: JSON.stringify({ from, ...(await ticketMessage(row)) }),
    }).catch(() => null);
    if (response?.ok) {
      await db.query("UPDATE public.ticket_mail SET delivered_at=now(),last_error=NULL WHERE id=$1", [id]);
      sent++;
    } else {
      await db.query(
        `UPDATE public.ticket_mail SET last_error=$2,next_at=now()+interval '5 minutes'*attempts WHERE id=$1`,
        [id, response ? "HTTP " + response.status : "network"],
      );
      failed++;
    }
  }
  return { sent, failed };
}
