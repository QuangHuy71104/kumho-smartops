import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { bookingBasePath } from "../../../lib/booking-demo-path";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { eligibleOffers } from "../../../lib/server/db/loyalty";
import { localTime } from "../../../lib/server/db/ops";
import Tracking from "./Tracking";
import styles from "./service.module.css";

const path = "/hanh-trinh";
const categories = ["Đúng giờ", "Phục vụ", "Vệ sinh", "Tiện nghi", "Trải nghiệm lái xe", "Trung chuyển"];
async function passenger() {
  if (bookingBasePath) redirect("/");
  const user = await getCurrentAppUser();
  if (!user) redirect("/dat-ve/dang-nhap?next=/hanh-trinh");
  return user.id;
}
async function seen() {
  "use server";
  const id = await passenger();
  await getWorkspacePool().query(
    "UPDATE public.passenger_alerts SET seen_at=now() WHERE user_id=$1 AND seen_at IS NULL",
    [id],
  );
  revalidatePath(path);
}
async function rate(form: FormData) {
  "use server";
  const id = await passenger();
  const scores = form.getAll("score").map(Number);
  const comment = String(form.get("comment") ?? "").trim();
  if (
    comment.length > 800 ||
    ![5, 6].includes(scores.length) ||
    scores.some((n) => !Number.isInteger(n) || n < 1 || n > 5)
  )
    redirect(path + "?loi=1");
  const result = await getWorkspacePool().query(
    `INSERT INTO public.trip_reviews(booking_id,scores,comment)
 SELECT b.id,$3::smallint[],$4 FROM public.ticket_bookings b JOIN public.ticket_trips t ON t.id=b.trip_id
 WHERE b.customer_auth_user_id=$1 AND b.id=$2 AND b.status='Đã giữ chỗ' AND b.payment_status='Đã thanh toán'
 AND t.status='completed' AND cardinality($3::smallint[])=CASE WHEN b.transfer_address IS NULL THEN 5 ELSE 6 END
 AND EXISTS (SELECT FROM public.booking_seats WHERE booking_id=b.id AND checked_in_at IS NOT NULL)
 ON CONFLICT DO NOTHING`,
    [id, form.get("ticket"), scores, comment],
  );
  if (!result.rowCount) redirect(path + "?loi=1");
  revalidatePath(path);
  redirect(path + "?camon=1");
}
export default async function Journeys({
  searchParams,
}: {
  searchParams: Promise<{ loi?: string; camon?: string }>;
}) {
  const user = await passenger();
  const query = await searchParams;
  const db = getWorkspacePool();
  const [{ rows: alerts }, { rows: trips }, { member, offers }] = await Promise.all([
    db.query(
      "SELECT message,created_at,seen_at,id FROM public.passenger_alerts WHERE user_id=$1 ORDER BY id DESC LIMIT 50",
      [user],
    ),
    db.query(
      `SELECT b.id,b.route_label,b.transfer_address,b.shuttle_status,b.pickup_at,t.status,
 to_char(t.service_date,'DD/MM/YYYY') AS day,p.latitude,p.longitude,p.recorded_at
 FROM public.ticket_bookings b JOIN public.ticket_trips t ON b.trip_id=t.id
 LEFT JOIN public.trip_positions p ON p.trip_id=t.id AND t.status='departed' AND p.recorded_at>now()-interval '3 minutes'
 WHERE b.customer_auth_user_id=$1 AND b.status='Đã giữ chỗ' AND b.payment_status='Đã thanh toán'
 AND (t.status='departed' OR (t.status IN ('scheduled','boarding') AND b.shuttle_status IS NOT NULL)
 OR (t.status='completed' AND EXISTS(SELECT FROM public.booking_seats WHERE booking_id=b.id AND checked_in_at IS NOT NULL)
 AND NOT EXISTS(SELECT FROM public.trip_reviews WHERE booking_id=b.id)))
 ORDER BY (t.status='completed'),t.service_date DESC LIMIT 30`,
      [user],
    ),
    eligibleOffers(db, user),
  ]);
  return (
    <div className={styles.page}>
      <section className={styles.banner}>
        <h1>Hành trình của tôi</h1>
        <p>
          KumhoGo · {member.name} · {member.points.toLocaleString("vi")} điểm
        </p>
        <p>Tiền vé trong 12 tháng qua · {member.spend.toLocaleString("vi")} ₫</p>
        <small>
          Mỗi 10.000 ₫ tiền vé được 1 điểm xếp hạng sau khi quét vé và hoàn thành chuyến. Không tính phí trung
          chuyển. Silver từ 200 điểm, Gold từ 500 và Platinum từ 1.000.
        </small>
        {offers.map((o) => (
          <p key={o.code}>
            {o.code} · giảm {o.percent}% đến {o.cap.toLocaleString("vi")} ₫ · hết hạn {o.expiry}
          </p>
        ))}
        <Link href="/gio-ve">Giỏ vé</Link> · <Link href="/van-don">Tra cứu vận đơn</Link>
      </section>
      {query.loi ? (
        <p role="alert">Kiểm tra lại điểm đánh giá và trạng thái vé.</p>
      ) : query.camon ? (
        <p role="status">Cảm ơn bạn đã đánh giá chuyến đi!</p>
      ) : null}
      {trips.some((t) => t.status === "departed") && <Tracking />}
      {trips.map((t) => (
        <article key={t.id}>
          <h2>
            {t.route_label} · {t.day}
          </h2>
          <small>{t.id}</small>
          {t.shuttle_status && (
            <p>
              Trung chuyển · {t.shuttle_status} · {localTime(t.pickup_at)}
            </p>
          )}
          {t.status === "departed" &&
            (t.recorded_at ? (
              <p>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${t.latitude}&mlon=${t.longitude}#map=16/${t.latitude}/${t.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Xem vị trí xe trên bản đồ
                </a>{" "}
                · {localTime(t.recorded_at)}
              </p>
            ) : (
              <p>Xe đang chạy. Chưa có vị trí cập nhật trong 3 phút qua.</p>
            ))}
          {t.status === "completed" && (
            <>
              <p>Đánh giá chuyến đi từ 1 (rất chưa hài lòng) đến 5 (rất hài lòng)</p>
              <form action={rate}>
                <input type="hidden" name="ticket" value={t.id} />
                {categories.slice(0, t.transfer_address ? 6 : 5).map((c) => (
                  <label key={c}>
                    {c}
                    <select name="score" required defaultValue="">
                      <option value="">Chọn điểm</option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  Góp ý<input name="comment" maxLength={800} />
                </label>
                <button>Gửi đánh giá</button>
              </form>
            </>
          )}
        </article>
      ))}
      <section>
        <h2>Thông báo gần đây</h2>
        {alerts.some((a) => !a.seen_at) && (
          <form action={seen}>
            <button>Đánh dấu tất cả đã đọc</button>
          </form>
        )}
        {alerts.length ? (
          <ul>
            {alerts.map((a) => (
              <li key={a.id} data-new={!a.seen_at}>
                {a.message}
                <small>{localTime(a.created_at)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>Thông tin về vé, chuyến xe và phản hồi hỗ trợ sẽ xuất hiện tại đây.</p>
        )}
      </section>
    </div>
  );
}
