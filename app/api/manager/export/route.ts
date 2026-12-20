import { practiceSelected } from "../../../../lib/server/db/practice";
import { z } from "zod";
import { requireManager } from "../../../../lib/supabase/server";
import { getStaffPool } from "../../../../lib/server/db/staff-pool";
import { readPassengerReport, reportDays } from "../../../../lib/server/db/passenger-report";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
import { ApplicationError } from "../../../../modules/shared/application/errors";
import { excelFile, pdfFile, type Report } from "../../../../lib/server/reports/files";
import { operatingDate } from "../../../_lib/operating-time";

const input = z.object({
  loai: z.enum(["doanh-thu", "chi-phi", "doi-soat", "hanh-khach"]),
  tep: z.enum(["xlsx", "pdf"]),
  ky: z.enum(["7", "30", "90"]).optional(),
  chuyen: z
    .string()
    .regex(/^TRP-[A-Z0-9-]{5,22}$/)
    .optional(),
});
async function collect({ loai, ky, chuyen }: z.infer<typeof input>): Promise<Report> {
  await requireManager(loai === "hanh-khach" ? "timetable:manage" : "report:export");
  const days = reportDays(ky);
  const db = getStaffPool();
  const source = await practiceSelected() ? "Thực hành · " : "";
  const caption = source + (chuyen ? chuyen : days + " ngày theo ngày chạy") + "  ·  " + operatingDate() + "  ·  VND";
  if (loai === "doanh-thu") {
    const data = await readPassengerReport(days);
    return {
      title: "Doanh thu vé theo tuyến",
      caption,
      columns: ["Ngày", "Tuyến", "Chuyến", "Đã bán", "Đã lên", "Đã thu", "Đã hoàn", "Thực thu"],
      amounts: [5, 6, 7],
      wide: 1,
      rows: data.map((r) => [
        r.day,
        r.route,
        r.trips,
        r.sold,
        r.boarded,
        +r.gross,
        +r.refunded,
        +r.gross - Number(r.refunded),
      ]),
    };
  }
  if (loai === "hanh-khach") {
    if (!chuyen) throw new ApplicationError("VALIDATION_FAILED", "Hãy chọn chuyến.");
    const {
      rows: [t],
    } = await db.query(
      `SELECT r.origin||' → '||r.destination AS route,to_char(t.service_date,'DD/MM/YYYY') AS day,to_char(t.departure_time,'HH24:MI') AS dep
    FROM public.ticket_trips t JOIN public.ticket_routes r ON r.id=t.route_id WHERE t.id=$1 AND t.published_at IS NOT NULL`,
      [chuyen],
    );
    if (!t) throw new ApplicationError("NOT_FOUND", "Không tìm thấy chuyến.");
    const { rows } = await db.query(
      `SELECT b.customer_name,b.customer_phone,b.payment_status,b.transfer_address,s.seat_code,
    CASE WHEN s.checked_in_at IS NOT NULL THEN 'Đã lên' WHEN s.absent_at IS NOT NULL THEN 'Vắng' ELSE 'Chưa lên' END AS state
    FROM public.ticket_bookings b JOIN public.booking_seats s ON s.booking_id=b.id WHERE b.trip_id=$1 AND b.status='Đã giữ chỗ' ORDER BY s.seat_code`,
      [chuyen],
    );
    return {
      title: "Danh sách hành khách",
      caption: source + [chuyen, t.day, t.dep, t.route].join("  ·  "),
      columns: ["Ghế", "Hành khách", "Điện thoại", "Thanh toán", "Trạng thái", "Trung chuyển"],
      amounts: [],
      wide: 5,
      rows: rows.map((b) => [
        b.seat_code,
        b.customer_name,
        b.customer_phone,
        b.payment_status,
        b.state,
        b.transfer_address || "—",
      ]),
    };
  }
  const range = `t.published_at IS NOT NULL AND CASE WHEN $1::text IS NOT NULL THEN t.id=$1 ELSE t.service_date BETWEEN (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-($2::int-1) AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date END`;
  const params = [chuyen ?? null, days];
  if (loai === "chi-phi") {
    const { rows } = await db.query(
      `SELECT t.service_date::text AS day,t.id,c.receipt,c.category,c.amount FROM public.trip_costs c JOIN public.ticket_trips t ON t.id=c.trip_id WHERE ${range} ORDER BY t.service_date,t.id,c.id`,
      params,
    );
    return {
      title: "Chi phí theo chuyến",
      caption,
      columns: ["Ngày chạy", "Mã chuyến", "Khoản chi", "Chứng từ", "Chi phí"],
      amounts: [4],
      wide: 3,
      rows: rows.map((r) => [r.day, r.id, r.category, r.receipt, +r.amount]),
    };
  }
  const { rows } = await db.query(
    `SELECT t.service_date::text AS day,t.id,t.settled_at,
 coalesce((SELECT sum(b.total_amount-coalesce(b.refund_amount,0)) FROM public.ticket_bookings b WHERE b.trip_id=t.id AND b.payment_status='Đã thanh toán'
 AND NOT EXISTS(SELECT FROM public.passenger_booking_orders o WHERE o.id=b.customer_order_id AND o.automatic_slot IS NOT NULL)),0) AS net,
 coalesce((SELECT sum(charge) FROM public.parcel_waybills WHERE trip_id=t.id AND stage='settled'),0) AS freight,
 coalesce((SELECT sum(amount) FROM public.trip_costs WHERE trip_id=t.id),0) AS cost FROM public.ticket_trips t WHERE ${range} ORDER BY t.service_date,t.id`,
    params,
  );
  return {
    title: "Đối soát theo chuyến",
    caption,
    columns: ["Ngày chạy", "Mã chuyến", "Thu vé", "Cước hàng", "Chi phí", "Còn lại", "Trạng thái"],
    amounts: [2, 3, 4, 5],
    wide: 1,
    rows: rows.map((r) => [
      r.day,
      r.id,
      +r.net,
      +r.freight,
      +r.cost,
      +r.net + Number(r.freight) - r.cost,
      r.settled_at ? "Đã chốt" : "Chưa chốt",
    ]),
  };
}
export async function GET(request: Request) {
  try {
    const parsed = input.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success || (parsed.data.loai === "doanh-thu" && parsed.data.chuyen))
      throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra loại báo cáo và kỳ báo cáo.");
    const report = await collect(parsed.data);
    const { tep, loai } = parsed.data;
    const bytes = tep === "pdf" ? await pdfFile(report) : await excelFile(report);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type":
          tep === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="ksops-${loai}-${operatingDate()}.${tep}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
