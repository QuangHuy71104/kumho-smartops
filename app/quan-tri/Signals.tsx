import { getWorkspacePool } from "../../lib/server/db/workspace-pool";
import { demandEstimate } from "../../lib/transport-rules";
import { Grid, Panel } from "./Operations";
import PortalPageLink from "../_components/PortalPageLink";
export default async function Signals() {
  const db = getWorkspacePool();
  const [
    {
      rows: [alert],
    },
    { rows: routes },
    { rows: vehicles },
  ] = await Promise.all([
    db.query(`SELECT (SELECT count(*) FROM public.trip_incidents WHERE closed_at IS NULL) AS incidents,
 (SELECT count(*) FROM public.ticket_bookings WHERE refund_status='pending') AS refunds,
 (SELECT count(*) FROM public.service_calendar WHERE trip_id IS NULL AND (service_date+departure) AT TIME ZONE 'Asia/Ho_Chi_Minh' BETWEEN now() AND now()+interval '24h') AS due,
 (SELECT count(*) FROM public.cash_sessions WHERE closed_at IS NOT NULL AND accepted_at IS NULL) AS sessions`),
    db.query(`WITH totals AS (SELECT t.id,t.route_id,t.seat_capacity,
 (SELECT count(*) FROM public.booking_seats s JOIN public.ticket_bookings b ON b.id=s.booking_id
 WHERE b.trip_id=t.id AND b.status='Đã giữ chỗ' AND b.payment_status='Đã thanh toán'
 AND NOT EXISTS(SELECT FROM public.passenger_booking_orders o WHERE o.id=b.customer_order_id AND automatic_slot IS NOT NULL)) AS sold,
 (SELECT avg(score) FROM public.trip_reviews v JOIN public.ticket_bookings b ON b.id=v.booking_id CROSS JOIN unnest(v.scores) score WHERE b.trip_id=t.id) AS rating
 FROM public.ticket_trips t WHERE t.status='completed' AND t.finished_at>=now()-interval '60 days')
 SELECT r.origin||' → '||r.destination AS label,count(*) AS n,sum(sold) AS sold,sum(seat_capacity) AS capacity, round(avg(rating),2) AS rating
 FROM totals JOIN public.ticket_routes r ON r.id=route_id GROUP BY r.id ORDER BY n DESC LIMIT 15`),
    db.query(`WITH distance AS (SELECT crew_vehicle_id, max(final_km)-min(final_km) AS km,
 extract(epoch FROM (max(finished_at)-min(finished_at)))/86400 AS days
 FROM public.ticket_trips WHERE finished_at>=now()-interval '60 days' AND status='completed' GROUP BY crew_vehicle_id HAVING count(*)>=7)
 SELECT v.id,v.service_remaining_km,CASE WHEN km>0 AND days>=7 THEN ceil(v.service_remaining_km*days/km) END AS remaining
 FROM public.vehicles v LEFT JOIN distance ON crew_vehicle_id=v.id WHERE retired_at IS NULL AND (service_remaining_km<=1000 OR
 (km>0 AND days>=7 AND v.service_remaining_km*days/km<=14)) ORDER BY service_remaining_km LIMIT 10`),
  ]);
  return (
    <Panel title="Cần theo dõi">
      <p>
        <PortalPageLink href="/quan-tri/van-hanh">
          {alert.due} lịch chờ trong 24 giờ · {alert.incidents} sự cố
        </PortalPageLink>
        {" · "}
        <PortalPageLink href="/quan-tri/doi-soat">{alert.refunds} khoản chờ hoàn</PortalPageLink>
        {" · "}
        <PortalPageLink href="/quan-tri/so-quy">{alert.sessions} ca chờ bàn giao</PortalPageLink>
      </p>
      <details>
        <summary>Nhu cầu và đánh giá · 60 ngày qua</summary>
        <p>
          Ước tính theo số ghế đã thanh toán trung bình từ 7 chuyến hoàn thành. Gợi ý tăng chuyến từ 90% sức chứa.
        </p>
        <Grid
          names={["Tuyến", "Chuyến", "Đánh giá", "Ghế/chuyến", "Tỷ lệ lấp đầy"]}
          rows={routes.map((r) => {
            const estimate = demandEstimate(+r.n, +r.sold, +r.capacity);
            return [
              r.label,
              r.n,
              r.rating ? r.rating + "/5" : "—",
              estimate?.seats ?? "Chưa đủ dữ liệu",
              estimate ? estimate.occupancy + "%" + (estimate.suggestExtra ? " · Xem xét tăng chuyến" : "") : "—",
            ];
          })}
        />
      </details>
      <details>
        <summary>Xe sắp bảo dưỡng · {vehicles.length}</summary>
        <p>
          Cảnh báo khi còn tối đa 1.000 km hoặc ước tính còn 14 ngày. Dự tính theo công tơ mét của ít nhất 7 chuyến
          trong 60 ngày, cách nhau tối thiểu 7 ngày từ chuyến đầu đến chuyến cuối.
        </p>
        <Grid
          names={["Biển số", "Còn lại", "Dự kiến"]}
          rows={vehicles.map((v) => [
            v.id,
            v.service_remaining_km + " km",
            v.remaining === null ? "Chưa đủ dữ liệu" : v.remaining + " ngày",
          ])}
        />
      </details>
    </Panel>
  );
}
