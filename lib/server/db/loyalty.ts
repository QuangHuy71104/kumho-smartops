import "server-only";
import type { Pool, PoolClient } from "pg";
import { membership } from "../../transport-rules.ts";

export async function loyalty(db: Pool | PoolClient, userId: string) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT coalesce(sum(b.total_amount-b.transfer_fee),0) AS spend
 FROM public.ticket_bookings b JOIN public.ticket_trips t ON t.id=b.trip_id
 JOIN public.passenger_booking_orders o ON o.id=b.customer_order_id
 WHERE b.customer_auth_user_id=$1 AND o.automatic_slot IS NULL AND t.status='completed'
 AND t.finished_at>=now()-interval '12 months' AND t.finished_at<=now()
 AND b.status='Đã giữ chỗ' AND b.payment_status='Đã thanh toán'
 AND EXISTS(SELECT FROM public.booking_seats WHERE booking_id=b.id AND checked_in_at IS NOT NULL)`,
    [userId],
  );
  const spend = Number(row.spend);
  return { spend, points: Math.floor(spend / 10000), ...membership(spend) };
}
export async function eligibleOffers(db: Pool | PoolClient, userId: string, code?: string) {
  if (code) await db.query("SELECT code FROM public.fare_offers WHERE code=$1 FOR UPDATE", [code]);
  const member = await loyalty(db, userId);
  const { rows } = await db.query<{ code: string; percent: number; cap: number; expiry: string }>(
    `SELECT code,percent,max_saving AS cap, to_char(ends,'DD/MM/YYYY') AS expiry
 FROM public.fare_offers f WHERE enabled AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN starts AND ends
 AND min_spend<=$2 AND ($3::text IS NULL OR code=$3)
 AND quota>(SELECT count(*) FROM public.fare_redemptions WHERE code=f.code)
 AND NOT EXISTS (SELECT FROM public.fare_redemptions WHERE code=f.code AND user_id=$1)
 ORDER BY ends,code`,
    [userId, member.spend, code ?? null],
  );
  return { member, offers: rows };
}
