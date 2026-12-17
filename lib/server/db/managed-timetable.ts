import "server-only";

import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { isTravelDate } from "../../../app/dat-ve/_lib/booking-search.ts";
import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { SEAT_LAYOUTS } from "../../../app/ve-xe/_lib/seat-layout.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { timetableCsv } from "../../timetable-csv.ts";
import { bookingTransaction } from "./passenger-bookings.ts";
import { requireManager } from "../../supabase/server.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

const textField = (max: number) => z.string().trim().min(2).max(max);
const timeField = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);
export const MANAGED_TRIP_ID = /^TRP-[A-Z0-9-]{5,20}$/u;

export const routeFields = z.object({
  origin: textField(180), destination: textField(180), duration: textField(40),
}).refine(({ origin, destination }) => origin.localeCompare(destination, "vi", { sensitivity: "accent" }) !== 0);

const tripInput = z.object({
  routeId: z.string().regex(/^[A-Z0-9-]{5,24}$/u),
  date: z.string().refine(isTravelDate),
  departure: timeField,
  arrival: timeField,
  vehicle: textField(100),
  service: textField(40),
  pickup: textField(180),
  dropoff: textField(180),
  capacity: z.string().regex(/^\d{1,2}$/u).transform(Number).pipe(z.number().int().min(1).max(60)),
  price: z.string().regex(/^\d{1,8}$/u).transform(Number).pipe(z.number().int().min(1).max(10_000_000)),
  layout: z.enum(Object.keys(SEAT_LAYOUTS) as [keyof typeof SEAT_LAYOUTS, ...(keyof typeof SEAT_LAYOUTS)[]]),
}).refine(({ departure, arrival }) => departure !== arrival);

export const timetableAction = z.enum(["suspend", "resume", "cancel"]);

type TimetableRow = {
  id: string; route_id: string; route: string; date: string; departure: string; arrival: string;
  vehicle_display: string; service_class: string; pickup_point: string; dropoff_point: string;
  seat_capacity: number; ticket_price: string; seat_layout: keyof typeof SEAT_LAYOUTS;
  crew_shift_id:string|null; status: string; sales_suspended_at: Date | null; published_at: Date | null; change_note: string | null;
  version: string; held: number;
};

export async function managedTimetable(id?: string) {
  const actor=await requireManager("timetable:manage");
  const pool = getWorkspacePool();
  const [routes, trips, affected] = await Promise.all([
    pool.query<{ id: string; origin: string; destination: string; duration_label: string }>(
      "SELECT id, origin, destination, duration_label FROM public.ticket_routes WHERE status = 'active' ORDER BY origin, destination",
    ),
    pool.query<TimetableRow>(`SELECT trip.id, trip.route_id, route.origin || ' → ' || route.destination AS route,
      trip.service_date::text AS date, to_char(trip.departure_time, 'HH24:MI') AS departure,
      to_char(trip.arrival_time, 'HH24:MI') AS arrival, trip.vehicle_display, trip.service_class,
      trip.pickup_point, trip.dropoff_point, trip.seat_capacity, trip.ticket_price, trip.seat_layout, trip.status,
      trip.crew_shift_id,trip.sales_suspended_at, trip.published_at, trip.change_note, coalesce(trip.changed_at::text, '') AS version,
      (SELECT count(*)::int FROM public.trip_reserved_seats WHERE trip_id = trip.id) AS held
      FROM public.ticket_trips AS trip JOIN public.ticket_routes AS route ON route.id = trip.route_id
      LEFT JOIN public.staff_members m ON m.user_id=$3
      WHERE ($4 OR (m.enabled AND (trip.branch_id IS NULL OR m.branch_id=trip.branch_id)))
      AND (($1::text IS NOT NULL AND trip.id = $1) OR ($1::text IS NULL
        AND (trip.published_at IS NOT NULL OR EXISTS (
          SELECT 1 FROM public.ticket_bookings ticket
          LEFT JOIN public.passenger_booking_orders orders ON orders.id = ticket.customer_order_id
          WHERE ticket.trip_id = trip.id AND ticket.status = 'Đã giữ chỗ' AND orders.automatic_slot IS NULL))
        AND trip.service_date >= (clock_timestamp() AT TIME ZONE $2)::date))
      ORDER BY trip.service_date, trip.departure_time, trip.id LIMIT 100`, [id ?? null, OPERATING_TIME_ZONE, actor.id, actor.role==="manager"]),
    id ? pool.query<{ id: string; customer_name: string; customer_phone: string; payment_status: string }>(
      `SELECT id, customer_name, customer_phone, payment_status FROM public.ticket_bookings
        WHERE trip_id = $1 AND status = 'Đã giữ chỗ' ORDER BY created_at DESC`, [id],
    ) : null,
  ]);
  return { routes: routes.rows, trips: trips.rows, affected: affected?.rows ?? [] };
}

export async function createManagedRoute(raw: unknown) {
  const route = routeFields.safeParse(raw);
  if (!route.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra điểm đi, điểm đến và thời lượng.");
  const { origin, destination, duration } = route.data;
  await getWorkspacePool().query(
    "INSERT INTO public.ticket_routes (id, origin, destination, duration_label) VALUES ($1, $2, $3, $4)",
    ["RT-" + randomBytes(9).toString("hex").toUpperCase(), origin, destination, duration],
  );
}

export async function saveManagedTrip(raw: unknown, id?: string, version?: string) {
  const parsed = tripInput.safeParse(raw);
  if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra ngày giờ, phương tiện, số chỗ và giá vé.");
  const actor=await requireManager("timetable:manage");
  return bookingTransaction(async(client) => {
    await client.query("SELECT set_config('ksops.actor',$1,true)",[actor.id]);
    return writeManagedTrip(client, parsed.data, id, version);
  });
}

export async function importManagedTimetable(input: string) {
  let rows: ReturnType<typeof timetableCsv>;
  try { rows = timetableCsv(input); }
  catch (error) { throw new ApplicationError("VALIDATION_FAILED", (error as Error).message); }
  const trips = rows.map((row, index) => {
    const result = tripInput.safeParse(row);
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", `Dòng ${index + 2} có thông tin chuyến không hợp lệ.`);
    return result.data;
  });
  const actor=await requireManager("timetable:manage");
  await bookingTransaction(async (client) => {
    await client.query("SELECT set_config('ksops.actor',$1,true)",[actor.id]);
    for (const [index, trip] of trips.entries()) {
      try { await writeManagedTrip(client, trip); }
      catch (error) {
        if (error instanceof ApplicationError) throw new ApplicationError(error.code, `Dòng ${index + 2}. ${error.message}`);
        throw error;
      }
    }
  });
  return trips.length;
}

async function writeManagedTrip(client: PoolClient, trip: z.infer<typeof tripInput>, id?: string, version?: string) {
  const { routeId, date, departure, arrival, vehicle, service, pickup, dropoff, capacity, price, layout } = trip;
  const tripId = id ?? "TRP-" + randomBytes(10).toString("hex").toUpperCase();
    if (id) {
      const locked = await client.query("SELECT 1 FROM public.ticket_trips WHERE id = $1 AND status='scheduled' AND EXISTS(SELECT FROM public.app_user_profiles p LEFT JOIN public.staff_members m ON m.user_id=p.auth_user_id WHERE p.auth_user_id=current_setting('ksops.actor')::uuid AND (p.role='manager' OR (m.enabled AND (ticket_trips.branch_id IS NULL OR m.branch_id=ticket_trips.branch_id)))) FOR UPDATE", [id]);
      if (!locked.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy chuyến đã chọn.");
    }
    const result = await client.query(
      `INSERT INTO public.ticket_trips AS trip
         (id, route_id, service_date, departure_time, arrival_time, vehicle_display, service_class,
          pickup_point, dropoff_point, seat_capacity, ticket_price, seat_layout, published_at, changed_at)
       SELECT $1, route.id, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), now()
         FROM public.ticket_routes route WHERE route.id = $2 AND route.status = 'active'
          AND ($3::date + $4::time) AT TIME ZONE $13 > clock_timestamp() + interval '30 minutes'
       ON CONFLICT (id) DO UPDATE SET route_id = excluded.route_id, service_date = excluded.service_date,
         departure_time = excluded.departure_time, arrival_time = excluded.arrival_time,
         vehicle_display = excluded.vehicle_display, service_class = excluded.service_class,
         pickup_point = excluded.pickup_point, dropoff_point = excluded.dropoff_point,
         seat_capacity = excluded.seat_capacity, ticket_price = excluded.ticket_price, seat_layout = excluded.seat_layout,
         published_at = coalesce(trip.published_at, now()), changed_at = now(), status = 'scheduled',
         accepted_at=NULL, crew_shift_id = NULL, crew_vehicle_id = NULL, updated_at = now()
       WHERE $14 AND trip.status IN ('scheduled', 'boarding') AND coalesce(trip.changed_at::text, '') = $15
         AND (trip.service_date + trip.departure_time) AT TIME ZONE $13 > clock_timestamp()
         AND NOT EXISTS (SELECT 1 FROM public.trip_reserved_seats WHERE trip_id = trip.id)
       RETURNING id`,
      [tripId, routeId, date, departure, arrival, vehicle, service, pickup, dropoff, capacity, price, layout,
        OPERATING_TIME_ZONE, Boolean(id), version ?? ""],
    ).catch((error: unknown) => {
      if ((error as { code?: string }).code === "23505") {
        throw new ApplicationError("IDEMPOTENCY_CONFLICT", "Đã có chuyến trên tuyến này vào giờ khởi hành đã chọn.");
      }
      throw error;
    });
    if (result.rowCount !== 1) {
      throw new ApplicationError("INVALID_TRANSITION", "Chuyến đã có vé, vừa thay đổi hoặc giờ khởi hành chưa hợp lệ. Tải lại và kiểm tra.");
    }
  await client.query("UPDATE public.service_calendar SET trip_id=NULL WHERE trip_id=$1",[tripId]);
  await client.query("UPDATE public.service_calendar SET trip_id=$1 WHERE route_id=$2 AND service_date=$3 AND departure=$4 AND trip_id IS NULL",[tripId,routeId,date,departure]);
  return tripId;
}

export async function changeTripAvailability(id: string, version: string, action: z.infer<typeof timetableAction>, note: string) {
  const actor=await requireManager("timetable:manage");
  await bookingTransaction(async (client) => {
    await client.query("SELECT set_config('ksops.actor',$1,true)",[actor.id]);
    const { rowCount } = await client.query(`SELECT 1 FROM public.ticket_trips
      WHERE id = $1 AND coalesce(changed_at::text, '') = $2 AND status IN ('scheduled', 'boarding')
        AND ($4 OR EXISTS(SELECT FROM public.staff_members m WHERE m.user_id=$5 AND m.enabled AND (ticket_trips.branch_id IS NULL OR m.branch_id=ticket_trips.branch_id)))
        AND (service_date + departure_time) AT TIME ZONE $3 > clock_timestamp() FOR UPDATE`, [id, version, OPERATING_TIME_ZONE, actor.role==="manager",actor.id]);
    if (!rowCount) throw new ApplicationError("INVALID_TRANSITION", "Chuyến vừa thay đổi hoặc đã khởi hành. Hãy tải lại.");
    if (action !== "suspend" && (await client.query("SELECT 1 FROM public.trip_incidents WHERE trip_id=$1 AND closed_at IS NULL",[id])).rowCount)
      throw new ApplicationError("INVALID_TRANSITION","Cần xử lý sự cố trong mục Vận hành chuyến.");
    if (action === "cancel") {
      if((await client.query("SELECT FROM public.parcel_waybills WHERE trip_id=$1",[id])).rowCount)
        throw new ApplicationError("INVALID_TRANSITION","Cần chuyển vận đơn trước khi hủy.");
      const held = await client.query("SELECT 1 FROM public.trip_reserved_seats WHERE trip_id = $1 LIMIT 1", [id]);
      if (held.rowCount) throw new ApplicationError("INVALID_TRANSITION", "Hãy xử lý các vé đã đặt trước khi hủy chuyến.");
    }
    await client.query(`UPDATE public.ticket_trips SET
      status = CASE WHEN $2 = 'cancel' THEN 'cancelled' ELSE status END,
      sales_suspended_at = CASE WHEN $2 = 'resume' THEN NULL ELSE clock_timestamp() END,
      published_at = CASE WHEN $2 = 'resume' THEN coalesce(published_at, now()) ELSE published_at END,
      change_note = nullif($3, ''), changed_at = clock_timestamp(), updated_at = now()
      WHERE id = $1`, [id, action, note]);
  });
}
