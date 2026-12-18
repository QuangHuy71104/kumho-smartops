import { deliverTickets } from "../../../../lib/server/db/ticket-mail";
import { timingSafeEqual } from "node:crypto";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";
import { bookingBasePath } from "../../../../lib/booking-demo-path";

export async function POST(request: Request) {
  const key = process.env.ALERT_JOB_SECRET;
  const token = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + key);
  if (bookingBasePath || !key || token.length !== expected.length || !timingSafeEqual(token, expected))
    return new Response(null, { status: 403 });
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_FROM;
  if (!apiKey || !from) return new Response(null, { status: 503 });
  const db = getWorkspacePool();
  const tickets = await deliverTickets(db, from, apiKey);
  const { rows } = await db.query(`SELECT a.id,p.email,a.message FROM public.passenger_alerts a
 JOIN public.app_user_profiles p ON a.user_id=p.auth_user_id
 WHERE a.mailed_at IS NULL AND a.created_at>=now()-interval '23 hours' AND p.identity_provider='google'
 AND a.message !~ '^(Đã ghi nhận thanh toán|Đã ghi nhận hoàn tiền|Đã hủy|Đã đổi chuyến) · ' AND p.email IS NOT NULL AND p.email<>'' ORDER BY a.id LIMIT 10`);
  let sent = 0;
  for (const row of rows) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "kumhogo-alert-" + row.id,
      },
      body: JSON.stringify({
        from,
        to: [row.email],
        subject: "Thông báo hành trình KumhoGo",
        text: row.message + "\nMở mục Hành trình của tôi trong tài khoản KumhoGo để kiểm tra.",
      }),
    }).catch(() => null);
    if (!response?.ok) break;
    await db.query("UPDATE public.passenger_alerts SET mailed_at=now() WHERE id=$1 AND mailed_at IS NULL", [
      row.id,
    ]);
    sent++;
  }
  return Response.json(
    { tickets, sent, queued: rows.length - sent },
    { status: !tickets.failed && sent === rows.length ? 200 : 502 },
  );
}
