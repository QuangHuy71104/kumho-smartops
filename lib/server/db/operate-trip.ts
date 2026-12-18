import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { demand, id, money, text } from "./operation-input.ts";
import { cancelBooking } from "./passenger-bookings.ts";
import { staffCan, type AppUserRole } from "../../staff-access.ts";

export const assignment = z.object({
  shift: text(32),
  vehicle: text(20),
  branch: text(24),
  confirmed: z.literal("on"),
  calendar: id.optional(),
  trip: text(24).optional(),
  arrival: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  fare: z.enum(["34", "22", "24"]).optional(),
});
type Actor = { id: string; role: AppUserRole };
export async function assignTrip(db: PoolClient, data: z.infer<typeof assignment>, actor: Actor) {
  const { shift, vehicle, branch, calendar, fare, arrival } = data;
  const zone = await db.query(
    `SELECT b.id FROM public.branches b LEFT JOIN public.staff_members m ON m.user_id=$1
    WHERE b.id=$2 AND b.status='active' AND ($3 OR (m.enabled AND m.branch_id=b.id))`,
    [actor.id, branch, actor.role === "manager"],
  );
  demand(zone.rowCount, "Kiểm tra chi nhánh được giao.");
  const trip = calendar ? "TRP-" + randomBytes(9).toString("hex").toUpperCase() : data.trip;
  demand(trip);
  if (calendar) {
    demand(fare && arrival);
    const price = { "34": 360000, "22": 420000, "24": 450000 }[fare];
    const added = await db.query(
      `INSERT INTO public.ticket_trips
      (id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,dropoff_point,seat_capacity,ticket_price,seat_layout,published_at,changed_at)
      SELECT $1,c.route_id,c.service_date,c.departure,$2::time,$3,$4,
        CASE WHEN c.route_id='RT-MDC-LD' THEN 'Quầy 32, 292 Đinh Bộ Lĩnh' ELSE '148–150 Lê Duẩn' END,
        CASE WHEN c.route_id='RT-MDC-LD' THEN '148–150 Lê Duẩn' ELSE '292 Đinh Bộ Lĩnh' END,$5,$6,$7,now(),now()
      FROM public.service_calendar c WHERE c.id=$8 AND c.trip_id IS NULL AND c.departure<>$2::time
        AND (c.service_date+c.departure) AT TIME ZONE 'Asia/Ho_Chi_Minh' > now()+interval '30 minutes'
        AND c.route_id IN ('RT-MDC-LD','RT-LD-MDC') FOR UPDATE`,
      [
        trip,
        arrival,
        vehicle,
        fare === "34" ? "Giường nằm" : "Giường phòng",
        Number(fare),
        price,
        fare === "34" ? "sleeper" : "cabin",
        calendar,
      ],
    );
    demand(added.rowCount, "Lịch đã mở bán hoặc đã qua hạn xác nhận.");
    await db.query("UPDATE public.service_calendar SET trip_id=$1 WHERE id=$2", [trip, calendar]);
  }
  const locked = await db.query(
    `SELECT 1 FROM public.ticket_trips WHERE id=$1 AND published_at IS NOT NULL
    AND status IN ('scheduled','boarding') AND ($2 OR branch_id IS NULL OR branch_id=$3) FOR UPDATE`,
    [trip, actor.role === "manager", branch],
  );
  demand(locked.rowCount);
  const driver = await db.query(
    `SELECT d.id FROM public.driver_shifts s JOIN public.drivers d ON d.id=s.driver_id
    WHERE s.id=$1 AND (d.branch_id IS NULL OR d.branch_id=$2) FOR UPDATE OF s,d`,
    [shift, branch],
  );
  demand(driver.rowCount);
  const bus = await db.query(
    `SELECT v.id FROM public.vehicles v JOIN public.ticket_trips t ON t.id=$2
    WHERE v.id=$1 AND v.retired_at IS NULL AND v.operational_status='Sẵn sàng' AND (v.branch_id IS NULL OR v.branch_id=$3)
      AND v.vehicle_type<>'Xe hàng' AND substring(v.capacity_label from '[0-9]+')::integer=t.seat_capacity
      AND (t.seat_layout NOT IN ('cabin','sleeper','bunk') OR v.vehicle_type='Xe giường nằm')
    FOR UPDATE OF v`,
    [vehicle, trip, branch],
  );
  demand(bus.rowCount, "Xe phải sẵn sàng, đúng chi nhánh, loại xe và sức chứa.");
  const overlap = await db.query(
    `SELECT 1 FROM public.ticket_trips a JOIN public.ticket_trips b ON b.id<>a.id
    JOIN public.driver_shifts s ON b.crew_shift_id=s.id WHERE a.id=$1 AND b.published_at IS NOT NULL
    AND b.status IN ('scheduled','boarding','departed') AND (b.crew_vehicle_id=$2 OR s.driver_id=$3)
    AND (a.service_date+a.departure_time, a.service_date+(a.arrival_time<a.departure_time)::int+a.arrival_time)
    OVERLAPS (b.service_date+b.departure_time, b.service_date+(b.arrival_time<b.departure_time)::int+b.arrival_time)`,
    [trip, vehicle, driver.rows[0].id],
  );
  demand(!overlap.rowCount, "Xe hoặc tài xế đã được phân công vào giờ này.");
  const result = await db.query(
    `UPDATE public.ticket_trips t SET crew_vehicle_id=$2,crew_shift_id=$3,branch_id=$4,
    accepted_at=NULL,changed_at=now(),updated_at=now() WHERE id=$1 RETURNING public.ticket_trip_crew_available(t) AS ready`,
    [trip, vehicle, shift, branch],
  );
  demand(result.rows[0]?.ready, "Kiểm tra thời gian ca làm, tình trạng tài xế và hạn giấy phép.");
}

export const tripCommand = z.object({
  trip: text(24),
  action: z.enum([
    "accept",
    "boarding",
    "departed",
    "completed",
    "incident",
    "resolve",
    "cancel",
    "shuttle",
    "presence",
  ]),
  note: text(500).optional(),
  km: money.pipe(z.number().max(9999999)).optional(),
  incident: id.optional(),
  booking: text(32).optional(),
  seat: text(12).optional(),
  presence: z.enum(["absent", "present", "reset"]).optional(),
  state: z.enum(["Đã liên hệ", "Đang đến", "Đã đón", "Khách vắng mặt"]).optional(),
  vehicle: text(20).optional(),
  driver: text(24).optional(),
  at: z.iso.datetime({ local: true }).optional(),
});
export const scopeSql = `($2::text='manager' OR
  ($2='driver' AND m.driver_id=s.driver_id AND m.enabled) OR
  ($2='dispatcher' AND m.enabled AND (m.branch_id=t.branch_id OR t.branch_id IS NULL)))`;

export async function transitionTrip(db: PoolClient, data: z.infer<typeof tripCommand>, actor: Actor) {
  const { trip, action, note } = data;
  const dispatch = staffCan(actor.role, "timetable:manage");
  const {
    rows: [t],
  } = await db.query(
    `SELECT t.*, public.ticket_trip_crew_available(t) AS ready,
    (t.service_date+t.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS departure,
    ((t.service_date+t.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') - now() <= interval '90 minutes' AS boarding_window
    FROM public.ticket_trips t LEFT JOIN public.driver_shifts s ON t.crew_shift_id=s.id
    LEFT JOIN public.staff_members m ON m.user_id=$1
    WHERE ${scopeSql} AND t.id=$3 AND t.published_at IS NOT NULL AND t.status NOT IN ('completed','cancelled')
    FOR UPDATE OF t`,
    [actor.id, actor.role, trip],
  );
  demand(t, "Chuyến không còn hoạt động hoặc không thuộc phân công.");
  if (action === "presence") {
    demand(t.status === "boarding" && t.accepted_at && data.seat && data.booking && data.presence);
    const result = await db.query(
      `UPDATE public.booking_seats s SET
      absent_at=CASE WHEN $4='absent' THEN now() END,absent_by=CASE WHEN $4='absent' THEN $5::uuid END,
      checked_in_at=CASE WHEN $4='present' THEN now() END,checked_in_by=CASE WHEN $4='present' THEN $5::uuid END
      FROM public.ticket_bookings b WHERE s.booking_id=b.id AND b.id=$1 AND b.trip_id=$2 AND s.seat_code=$3
      AND b.status='Đã giữ chỗ' AND s.checked_in_at IS NULL
      AND (($4='reset' AND s.absent_at IS NOT NULL) OR (s.absent_at IS NULL AND
        ($4='absent' OR ($4='present' AND b.customer_order_id IS NULL AND b.payment_status='Đã thanh toán'))))`,
      [data.booking, trip, data.seat, data.presence, actor.id],
    );
    demand(result.rowCount, "Ghế đã thay đổi hoặc chưa đủ điều kiện lên xe. Vui lòng kiểm tra lại.");
    return;
  }
  if (action === "incident") {
    demand(note);
    await db.query("INSERT INTO public.trip_incidents(trip_id,description) VALUES($1,$2)", [trip, note]);
    await db.query("UPDATE public.ticket_trips SET sales_suspended_at=now(),changed_at=now() WHERE id=$1", [trip]);
    return;
  }
  if (action === "resolve") {
    demand(dispatch && note && data.incident);
    demand(
      (
        await db.query(
          "UPDATE public.trip_incidents SET resolution=$1,closed_at=now() WHERE id=$2 AND trip_id=$3 AND closed_at IS NULL",
          [note, data.incident, trip],
        )
      ).rowCount,
    );
    return;
  }
  if (action === "cancel") {
    demand(
      actor.role === "manager" && t.status === "scheduled" && note && t.sales_suspended_at,
      "Quản lý tổng cần ngừng bán trước khi hủy toàn chuyến.",
    );
    demand(
      !(await db.query("SELECT 1 FROM public.parcel_waybills WHERE trip_id=$1", [trip])).rowCount,
      "Chuyến có vận đơn. Cần chuyển hàng sang chuyến khác trước khi hủy.",
    );
    demand(
      !(await db.query("SELECT 1 FROM public.trip_incidents WHERE trip_id=$1 AND closed_at IS NULL", [trip]))
        .rowCount,
      "Cần ghi nhận cách xử lý sự cố trước khi hủy.",
    );
    const tickets = await db.query(
      "SELECT id FROM public.ticket_bookings WHERE trip_id=$1 AND status='Đã giữ chỗ' ORDER BY customer_order_id,id",
      [trip],
    );
    for (const row of tickets.rows) await cancelBooking(db, row.id);
    await db.query(
      "UPDATE public.ticket_trips SET status='cancelled',changed_at=now(),change_note=$2 WHERE id=$1",
      [trip, note],
    );
    return;
  }
  if (action === "shuttle") {
    demand(
      t.status !== "departed" && dispatch && data.state && data.vehicle && data.driver && data.booking && data.at,
    );
    const res = await db.query(
      `UPDATE public.ticket_bookings b SET shuttle_status=$1, shuttle_vehicle=$2,shuttle_driver=$3,pickup_at=$4::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
      WHERE b.id=$5 AND b.trip_id=$6
      AND EXISTS(SELECT 1 FROM public.drivers WHERE id=$3 AND availability='Sẵn sàng' AND license_expiry>=b.service_date)
      AND EXISTS(SELECT 1 FROM public.ticket_trips main WHERE main.id=b.trip_id AND main.crew_vehicle_id<>$2
        AND main.crew_shift_id NOT IN (SELECT id FROM public.driver_shifts WHERE driver_id=$3)) AND b.status='Đã giữ chỗ' AND b.transfer_address IS NOT NULL
      AND $4::timestamp <= service_date+departure_time AND $4::timestamp >= service_date+departure_time-interval '6 hours'
      AND EXISTS(SELECT 1 FROM public.vehicles WHERE id=$2 AND vehicle_type<>'Xe hàng' AND retired_at IS NULL AND operational_status='Sẵn sàng' AND (branch_id IS NULL OR branch_id=$7))`,
      [data.state, data.vehicle, data.driver, data.at, data.booking, trip, t.branch_id],
    );
    demand(res.rowCount, "Kiểm tra điểm đón, xe và giờ trung chuyển trong 6 giờ trước chuyến.");
    return;
  }
  demand(t.crew_shift_id && t.crew_vehicle_id, "Cần phân công tài xế và phương tiện.");
  if (action === "accept") {
    demand(!t.accepted_at && t.ready && (actor.role === "driver" || dispatch));
    await db.query("UPDATE public.ticket_trips SET accepted_at=now(), changed_at=now() WHERE id=$1", [trip]);
    return;
  }
  demand(t.accepted_at, "Cần xác nhận nhận chuyến.");
  if (action === "boarding" || action === "departed") {
    demand(
      t.ready && t.boarding_window && !t.sales_suspended_at,
      "Kiểm tra ca, xe, trạng thái ngừng bán và thời gian đón khách (90 phút trước giờ đi).",
    );
    demand(
      action === "boarding"
        ? t.status === "scheduled"
        : t.status === "boarding" && Date.now() >= t.departure.getTime(),
      "Chưa đến giờ khởi hành hoặc trạng thái không hợp lệ.",
    );
    demand(
      !(await db.query("SELECT 1 FROM public.trip_incidents WHERE trip_id=$1 AND closed_at IS NULL", [trip]))
        .rowCount,
      "Cần xử lý sự cố trước.",
    );
    if (action === "departed") {
      const check = await db.query(
        `SELECT
        (SELECT count(*)::int FROM public.ticket_bookings b JOIN public.booking_seats s ON s.booking_id=b.id
          WHERE b.trip_id=$1 AND b.status='Đã giữ chỗ' AND s.checked_in_at IS NULL AND s.absent_at IS NULL) AS seats,
        (SELECT count(*)::int FROM public.parcel_waybills WHERE trip_id=$1 AND stage='received') AS parcels`,
        [trip],
      );
      const { seats, parcels } = check.rows[0];
      demand(
        !seats && !parcels,
        `Còn ${seats} ghế chưa kiểm tra và ${parcels} kiện chưa lên xe. Vui lòng xử lý trước khi xuất bến.`,
      );
    }
    if (action === "departed")
      demand(
        (
          await db.query(
            `UPDATE public.vehicles SET operational_status='Đang chạy',current_assignment=$2,
      current_driver_name=d.full_name FROM public.driver_shifts s JOIN public.drivers d ON d.id=s.driver_id
      WHERE vehicles.id=$1 AND s.id=$3 AND operational_status='Sẵn sàng' AND retired_at IS NULL`,
            [t.crew_vehicle_id, trip, t.crew_shift_id],
          )
        ).rowCount,
      );
  } else {
    demand(
      !(await db.query("SELECT 1 FROM public.trip_incidents WHERE trip_id=$1 AND closed_at IS NULL", [trip]))
        .rowCount,
      "Cần đóng sự cố trước khi kết thúc.",
    );
    demand(action === "completed" && t.status === "departed" && data.km !== undefined);
    demand(
      (
        await db.query(
          `UPDATE public.vehicles SET operational_status='Sẵn sàng',current_assignment='Chưa phân công',current_driver_name='Chưa phân công',
      service_remaining_km=greatest(0,service_remaining_km-($2-odometer_km)),odometer_km=$2
      WHERE id=$1 AND odometer_km<=$2 AND current_assignment=$3`,
          [t.crew_vehicle_id, data.km, trip],
        )
      ).rowCount,
      "Kiểm tra số km cuối chuyến.",
    );
    await db.query("DELETE FROM public.trip_positions WHERE trip_id=$1", [trip]);
  }
  await db.query(
    `UPDATE public.ticket_trips SET status=$2::text,changed_at=now(),updated_at=now(),
    departed_at=CASE WHEN $2='departed' THEN now() ELSE departed_at END,
    finished_at=CASE WHEN $2='completed' THEN now() END,final_km=$3 WHERE id=$1`,
    [trip, action, data.km ?? null],
  );
}
