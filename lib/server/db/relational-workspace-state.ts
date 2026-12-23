import { scopeStaff, getStaffPool, staffIdentity } from "./staff-pool.ts";
import { bookingBasePath } from "../../booking-demo-path.ts";
import "server-only";

import type { PoolClient, QueryResult } from "pg";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { decodeChecklistStore, type MaintenanceSnapshot, type WorkOrder } from "../../../app/bao-duong/_lib/maintenance.ts";
import { decodeStoredDispatchTasks } from "../../../app/dieu-phoi/_lib/dispatch.ts";
import { decodeStoredOrders } from "../../../app/don-hang/_lib/orders.ts";
import { decodeCreatedContractRequests } from "../../../app/hop-dong/_lib/contract-data.ts";
import { decodePaidInvoiceIds } from "../../../app/tai-chinh/_lib/finance.ts";
import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { type DemoBooking } from "../../../app/ve-xe/_lib/ticket-data.ts";
import { seatLayout } from "../../../app/ve-xe/_lib/seat-layout.ts";
import type { WorkspaceStateKey } from "../../workspace-state.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
import { listCustomerProfiles } from "./customer-crm.ts";
import { isOnlineGoogleEmail, ONLINE_GOOGLE_EMAIL_SUFFIX } from "../payments/vnpay-google-session.ts";

const ORGANIZATION_ID = "KSO-TRANSPORT";

type Queryable = {
  query: (text: string, values?: readonly unknown[]) => Promise<QueryResult>;
};

function isoDate(value: unknown) {
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new Error("Invalid database date value.");
  return parsed.toISOString().slice(0, 10);
}

function dateLabel(value: unknown) {
  const [year, month, day] = isoDate(value).split("-");
  return `${day}/${month}/${year}`;
}

function timeLabel(value: string) {
  return value.slice(0, 5);
}

async function rows(queryable: Queryable, sql: string, values?: readonly unknown[]) {
  return (await queryable.query(sql, values)).rows;
}

async function readOrders(queryable: Queryable) {
  return (await rows(queryable, `
    SELECT id, customer_name, service_type, cargo_type, origin, destination,
           distance_label, created_at, pickup_window, sla_deadline, sla_state,
           status, package_count, weight_kg, assignee, note, record_source, contact
      FROM public.transport_orders
     ORDER BY created_at DESC, id
  `)).map((row) => ({
    id: row.id,
    customerAlias: row.customer_name,
    service: row.service_type,
    cargo: row.cargo_type,
    origin: row.origin,
    destination: row.destination,
    distanceLabel: row.distance_label,
    createdAt: new Date(row.created_at).toISOString(),
    pickupWindow: row.pickup_window,
    slaDeadline: new Date(row.sla_deadline).toISOString(),
    slaState: row.sla_state,
    status: row.status,
    packageCount: Number(row.package_count),
    weightKg: Number(row.weight_kg),
    assigneeAlias: row.assignee,
    note: row.note,
    contact: row.contact,
    source: row.record_source === "operator" ? "local-demo" : "seed",
  }));
}

async function readDispatch(queryable: Queryable) {
  return (await rows(queryable, `
    SELECT a.id, a.branch_id, coalesce(t.service_date,a.service_date) AS service_date, a.shift,
           CASE WHEN t.id IS NULL THEN a.time_range ELSE to_char(t.departure_time,'HH24:MI')||' – '||to_char(t.arrival_time,'HH24:MI') END AS time_range,
           a.dispatch_type, coalesce(t.route_id,a.route_code) AS route_code, coalesce(t.pickup_point,a.origin) AS origin,
           coalesce(t.dropoff_point,a.destination) AS destination,
           CASE WHEN t.id IS NULL THEN a.vehicle_id ELSE t.crew_vehicle_id END AS vehicle_id,
           CASE WHEN t.id IS NULL THEN a.driver_id ELSE s.driver_id END AS driver_id,
           CASE WHEN t.id IS NULL THEN a.vehicle_display ELSE coalesce(t.crew_vehicle_id,'Chưa gán xe') END AS vehicle_display,
           CASE WHEN t.id IS NULL THEN a.driver_display ELSE coalesce(d.full_name,'Chưa gán tài xế') END AS driver_display,
           a.capacity_label, CASE WHEN t.id IS NULL THEN a.used_capacity ELSE
             (SELECT count(*) FROM public.trip_reserved_seats WHERE trip_id=t.id) END AS used_capacity,
           coalesce(t.seat_capacity,a.total_capacity) AS total_capacity, a.capacity_unit, a.status,
           a.risk_level, a.warnings, a.note
      FROM public.dispatch_tasks a
      LEFT JOIN public.ticket_trips t ON a.id='DP-'||t.id AND t.id LIKE 'TRP-TH-%'
      LEFT JOIN public.driver_shifts s ON s.id=t.crew_shift_id
      LEFT JOIN public.drivers d ON d.id=s.driver_id
     WHERE coalesce(t.service_date,a.service_date) BETWEEN (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+6
       AND t.status IS DISTINCT FROM 'cancelled'
     ORDER BY service_date, time_range, a.id
  `)).map((row) => ({
    id: row.id,
    date: isoDate(row.service_date),
    shift: row.shift,
    time: row.time_range,
    branch: row.branch_id,
    type: row.dispatch_type,
    routeCode: row.route_code,
    origin: row.origin,
    destination: row.destination,
    vehicleId: row.vehicle_id,
    driverId: row.driver_id,
    vehicleAlias: row.vehicle_display,
    driverAlias: row.driver_display,
    capacityLabel: row.capacity_label,
    usedCapacity: Number(row.used_capacity),
    totalCapacity: Number(row.total_capacity),
    capacityUnit: row.capacity_unit,
    status: row.status,
    risk: row.risk_level,
    warnings: row.warnings,
    note: row.note,
  }));
}

export async function readFleet(queryable: Queryable = getWorkspacePool()): Promise<import("../../../app/doi-xe/_lib/fleet.ts").Vehicle[]> {
  return (await rows(queryable, "SELECT * FROM public.vehicles WHERE retired_at IS NULL ORDER BY id")).map((row) => ({
    id: row.id,
    name: row.name,
    type: row.vehicle_type,
    status: row.operational_status,
    depot: row.depot,
    driver: row.current_driver_name,
    assignment: row.current_assignment,
    nextMilestone: row.next_milestone,
    odometer: Number(row.odometer_km),
    serviceRemaining: Number(row.service_remaining_km),
    readiness: Number(row.readiness_percent),
    capacity: row.capacity_label,
    lastInspection: row.last_inspection,
  }));
}

export async function readDrivers(queryable: Queryable) {
  const [driverRows, documentRows, scheduleRows] = await Promise.all([
    rows(queryable, "SELECT * FROM public.drivers ORDER BY id"),
    rows(queryable, "SELECT * FROM public.driver_documents ORDER BY driver_id, sort_order"),
    rows(queryable, "SELECT * FROM public.driver_schedules ORDER BY driver_id, sort_order"),
  ]);
  return driverRows.map((row) => ({
    id: row.id,
    name: row.full_name,
    availability: row.availability,
    shift: row.shift,
    shiftWindow: row.shift_window,
    licenseClass: row.license_class,
    licenseExpiry: dateLabel(row.license_expiry),
    compliance: Number(row.compliance_percent),
    hoursThisWeek: Number(row.hours_this_week),
    assignment: row.current_assignment,
    vehicle: row.vehicle_id ?? "Chưa gán xe",
    homeBase: row.home_base,
    documents: documentRows.filter((item) => item.driver_id === row.id).map((item) => ({
      label: item.document_name,
      state: item.verification_state,
      note: item.note,
    })),
    schedule: scheduleRows.filter((item) => item.driver_id === row.id).map((item) => ({
      time: item.time_label,
      task: item.task,
      note: item.note,
    })),
  }));
}

export async function readTicketCatalog(queryable: Queryable = getWorkspacePool()) {
  const [routeRows, tripRows, seatRows] = await Promise.all([
    rows(queryable, "SELECT * FROM public.ticket_routes WHERE status = 'active' ORDER BY id"),
    rows(queryable, `SELECT trip.*, service_date::text AS travel_day, (extract(epoch FROM ((service_date + departure_time) AT TIME ZONE $1)) * 1000)::float8 AS departure_at
      FROM public.ticket_trips trip
      WHERE status IN ('scheduled', 'boarding')
        AND published_at IS NOT NULL AND sales_suspended_at IS NULL
        AND public.ticket_trip_crew_available(trip)
        ${bookingBasePath ? "" : "AND trip.crew_shift_id IS NOT NULL"}
        AND service_date + departure_time > clock_timestamp() AT TIME ZONE $1
      ORDER BY service_date, departure_time, id`, [OPERATING_TIME_ZONE]),
    rows(queryable, `SELECT seat.trip_id, seat.seat_code FROM public.trip_reserved_seats seat
      JOIN public.ticket_trips trip ON trip.id = seat.trip_id
      WHERE trip.published_at IS NOT NULL AND trip.sales_suspended_at IS NULL
        AND trip.status IN ('scheduled', 'boarding') AND trip.service_date + trip.departure_time > clock_timestamp() AT TIME ZONE $1
      ORDER BY seat.trip_id, seat.seat_code`, [OPERATING_TIME_ZONE]),
  ]);
  const activeTripRoutes = new Set(tripRows.map((trip) => trip.route_id));
  const reserved = Map.groupBy(seatRows, (seat) => seat.trip_id);
  return {
    routes: routeRows.filter((route) => activeTripRoutes.has(route.id))
      .map((row) => ({ id: row.id, origin: row.origin, destination: row.destination, duration: row.duration_label })),
    trips: tripRows.filter((row) => routeRows.some((route) => route.id === row.route_id)).map((row) => {
      const reservations = reserved.get(row.id) ?? [];
      return {
        id: row.id,
        routeId: row.route_id,
        date: row.travel_day as string,
        departure: timeLabel(row.departure_time),
        departureAt: Number(row.departure_at),
        arrival: timeLabel(row.arrival_time),
        vehicle: row.vehicle_display,
        seatLayout: seatLayout(row.seat_layout),
        serviceClass: row.service_class,
        pickupPoint: row.pickup_point,
        dropoffPoint: row.dropoff_point,
        capacity: Number(row.seat_capacity),
        price: Number(row.ticket_price),
        reservedSeats: reservations.map((seat) => seat.seat_code),
      };
    }),
  };
}

export async function readBookings(queryable: Queryable = getWorkspacePool(), onlineOnly = false, window?: { day?: string; bookingId?: string; tripId?: string }): Promise<DemoBooking[]> {
  const bookingRows = await rows(queryable, `
    SELECT booking.*, coalesce(purchase.customer_email, booking.customer_email) AS contact_email,
           purchase.hold_expires_at, purchase.hold_expired_at,
           account.identity_provider, account.email AS account_email,
           customer.id AS crm_id, customer.auth_user_id AS crm_owner,
           coalesce(owner.preferred_name, owner.display_name, customer.display_name) AS crm_name,
           coalesce(owner.email, customer.contact_email) AS crm_email,
           customer.contact_phone AS crm_phone, coalesce(owner.address, customer.contact_address) AS crm_address,
           (extract(epoch FROM ((booking.service_date + trip.arrival_time
             + CASE WHEN trip.arrival_time < trip.departure_time THEN interval '1 day' ELSE interval '0' END
           ) AT TIME ZONE $2)) * 1000)::float8 AS arrives_at,
           payment.mode AS online_mode, payment.status AS online_status, payment.provider_transaction,
           ARRAY(SELECT seat_code FROM public.booking_seats WHERE booking_id = booking.id ORDER BY seat_code) AS seats
      FROM public.ticket_bookings AS booking
      JOIN public.ticket_trips AS trip ON trip.id = booking.trip_id
      LEFT JOIN public.passenger_booking_orders AS purchase ON purchase.id = booking.customer_order_id
      LEFT JOIN public.app_user_profiles AS account ON account.auth_user_id = booking.customer_auth_user_id
      LEFT JOIN public.customers AS customer
        ON customer.id = booking.customer_profile_id OR
           (booking.customer_profile_id IS NULL AND customer.auth_user_id = booking.customer_auth_user_id)
      LEFT JOIN public.app_user_profiles AS owner ON owner.auth_user_id = customer.auth_user_id
      LEFT JOIN LATERAL (
        SELECT mode, CASE WHEN mode = 'demo' AND status = 'pending' AND expires_at <= statement_timestamp()
          THEN 'failed' ELSE status END AS status, provider_transaction
          FROM public.passenger_order_payments
         WHERE order_id = booking.customer_order_id
           AND (booking.payment_status <> 'Đã thanh toán' OR status = 'paid')
         ORDER BY (status = 'review') DESC, created_at DESC LIMIT 1
      ) AS payment ON true
     WHERE purchase.automatic_slot IS NULL
       ${window ? `AND (CASE WHEN $3::text IS NOT NULL THEN booking.id = $3
        WHEN $5::text IS NOT NULL THEN booking.trip_id = $5
        WHEN $4::date IS NOT NULL THEN booking.service_date = $4
        ELSE booking.service_date >= (now() AT TIME ZONE $2)::date END)` : ""}
       AND ($1::text IS NULL OR (purchase.id IS NOT NULL AND right(account.email, length($1)) = $1))
     ORDER BY booking.created_at DESC, booking.id`, [onlineOnly ? ONLINE_GOOGLE_EMAIL_SUFFIX : null,
      OPERATING_TIME_ZONE, ...(window ? [window.bookingId ?? null, window.day ?? null, window.tripId ?? null] : [])]);
  return bookingRows.map((row) => {
    const linkedGoogle = isOnlineGoogleEmail(row.account_email);
    const customerContactSource = linkedGoogle || row.crm_owner || row.identity_provider === "google" ? "google" : "staff";
    return {
      id: row.id,
      tripId: row.trip_id,
      routeLabel: row.route_label,
      date: isoDate(row.service_date),
      departure: timeLabel(row.departure_time),
      seats: row.seats,
      total: Number(row.total_amount),
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      customerEmail: row.contact_email,
      customerProfileId: row.crm_id ?? undefined,
      customerContactSource,
      customerContact: row.crm_id ? { id: row.crm_id, name: row.crm_name, email: row.crm_email, phone: row.crm_phone,
        address: row.crm_address, source: customerContactSource } : undefined,
      googleOwnerId: linkedGoogle && onlineOnly ? row.account_email.slice(0, -ONLINE_GOOGLE_EMAIL_SUFFIX.length) : undefined,
      arrivesAt: row.arrives_at,
      transferAddress: row.transfer_address,
      transferPoint: row.transfer_point,
      transferFee: row.transfer_fee,
      parcelQuantity: row.parcel_quantity,
      parcelNote: row.parcel_note,
      bookingChannel: row.booking_channel,
      customerOrderId: row.customer_order_id ?? undefined,
      holdExpiresAt: row.hold_expires_at instanceof Date ? row.hold_expires_at.toISOString() : undefined,
      holdExpired: row.hold_expired_at != null,
      paymentStatus: row.payment_status,
      paymentMethod: row.payment_method,
      source: onlineOnly ? "vnpay" : "main",
      onlineStatus: row.online_status ?? undefined,
      paymentProvider: row.online_mode === "vnpay_sandbox" ? "VNPay"
        : row.online_mode === "demo" ? "QR" : row.online_mode ? "OnePay" : undefined,
      refundStatus: row.refund_status ?? undefined,
      refundAmount: row.refund_amount === null ? undefined : Number(row.refund_amount),
      refundedAt: row.refunded_at?.toISOString(),
      refundReference: row.refund_reference ?? undefined,
      providerTransaction: row.provider_transaction ?? undefined,
    };
  });
}

function contractFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    groupType: row.customer_group_type,
    passengerCount: Number(row.passenger_count),
    vehicleType: row.vehicle_type,
    vehicleCount: Number(row.vehicle_count),
    startDate: isoDate(row.start_date),
    endDate: isoDate(row.end_date),
    pickup: row.pickup_point,
    destination: row.destination,
    status: row.status,
    owner: row.account_owner,
    estimatedValue: Number(row.estimated_value),
    createdAt: row.created_label,
    contact: row.contact,
  };
}

async function readContracts(queryable: Queryable, source: "catalog" | "operator") {
  return (await rows(
    queryable,
    "SELECT * FROM public.contract_requests WHERE record_source = $1 ORDER BY start_date, id",
    [source],
  )).map(contractFromRow);
}

export async function readMaintenance(queryable: Queryable = getStaffPool()): Promise<MaintenanceSnapshot> {
  const [orderRows, checklistRows, scheduleRows] = await Promise.all([
    rows(queryable, "SELECT * FROM public.maintenance_orders ORDER BY due_date, id"),
    rows(queryable, "SELECT * FROM public.maintenance_checklist_items ORDER BY maintenance_order_id, sort_order"),
    rows(queryable, "SELECT * FROM public.maintenance_schedule ORDER BY schedule_date, sort_order"),
  ]);
  const workOrders = orderRows.map((row): WorkOrder => ({
    id: row.id,
    vehicle: row.vehicle_name,
    vehicleCode: row.vehicle_id,
    job: row.job_name,
    status: row.status,
    priority: row.priority,
    dueDate: dateLabel(row.due_date),
    dueOdometer: Number(row.due_odometer_km),
    currentOdometer: Number(row.current_odometer_km),
    dailyKm: Number(row.daily_distance_km),
    remainingKm: Number(row.remaining_km),
    technician: row.technician_team,
    bay: row.workshop_bay,
    duration: row.duration_label,
    checklist: checklistRows.filter((item) => item.maintenance_order_id === row.id).map((item) => ({
      id: item.item_code,
      label: item.item_label,
      done: item.default_completed,
    })),
  }));
  return {
    workOrders,
    mileageAlerts: [...workOrders]
      .filter((order) => order.remainingKm <= order.dailyKm * 2)
      .sort((first, second) => first.remainingKm - second.remainingKm)
      .slice(0, 4),
    schedule: scheduleRows.map((row) => ({
      day: isoDate(row.schedule_date).slice(8, 10),
      month: `THÁNG ${Number(isoDate(row.schedule_date).slice(5, 7))}`,
      time: row.time_label,
      title: row.title,
      team: row.technician_team,
    })),
  };
}

async function readChecklistStore(queryable: Queryable) {
  const checklistRows = await rows(
    queryable,
    "SELECT maintenance_order_id, item_code, is_completed FROM public.maintenance_checklist_items ORDER BY maintenance_order_id, sort_order",
  );
  const store: Record<string, Record<string, boolean>> = {};
  for (const row of checklistRows) {
    store[row.maintenance_order_id] ??= {};
    store[row.maintenance_order_id][row.item_code] = row.is_completed;
  }
  return store;
}

export async function readFinance(queryable: Queryable = getWorkspacePool()) {
  const [invoiceRows, cashRows, expenseRows] = await Promise.all([
    rows(queryable, `SELECT *, due_date < (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS overdue FROM public.invoices ORDER BY id DESC`),
    rows(queryable, `WITH dates AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - n AS business_date FROM generate_series(0,6) n),
      movements AS (
        SELECT collected_at AS at, total_amount AS income, 0 AS expense FROM public.ticket_bookings WHERE collected_at IS NOT NULL
        UNION ALL SELECT refunded_at,0,refund_amount FROM public.ticket_bookings WHERE refund_status='refunded'
        UNION ALL SELECT created_at,0,amount FROM public.trip_costs
        UNION ALL SELECT paid_at,amount,0 FROM public.invoices WHERE manually_paid AND service_type <> 'Vé hành khách'
      ) SELECT business_date, coalesce(sum(income),0) AS income, coalesce(sum(expense),0) AS expense
        FROM dates LEFT JOIN movements ON (at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=business_date GROUP BY business_date ORDER BY business_date`),
    rows(queryable, `SELECT category AS label,sum(amount) AS amount,round(sum(amount)*100/sum(sum(amount)) over(),1) AS percentage
      FROM public.trip_costs WHERE created_at >= date_trunc('month',now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'
      GROUP BY category ORDER BY sum(amount) DESC`),
  ]);
  return {
    invoices: invoiceRows.map((row) => ({
      id: row.id,
      customer: row.customer_name,
      reference: row.reference_code,
      service: row.service_type,
      amount: Number(row.amount),
      dueDate: dateLabel(row.due_date),
      status: row.manually_paid || row.original_status === "Đã thanh toán" ? "Đã thanh toán" : row.overdue ? "Quá hạn" : "Chờ thanh toán",
    })),
    cashFlow: cashRows.map((row) => ({
      day: `${isoDate(row.business_date).slice(8, 10)}/${isoDate(row.business_date).slice(5, 7)}`,
      income: Number(row.income),
      expense: Number(row.expense),
    })),
    expenseBreakdown: expenseRows.map((row) => ({
      label: row.label,
      value: Number(row.percentage),
      amount: Number(row.amount),
    })),
  };
}

async function readReports(queryable: Queryable) {
  const [snapshotRows, serviceRows, routeRows] = await Promise.all([
    rows(queryable, "SELECT * FROM public.report_snapshots"),
    rows(queryable, "SELECT * FROM public.service_performance ORDER BY sort_order"),
    rows(queryable, "SELECT * FROM public.route_performance ORDER BY sort_order"),
  ]);
  return {
    snapshots: Object.fromEntries(snapshotRows.map((row) => [row.period, {
      revenue: row.revenue_label,
      utilization: row.utilization_label,
      onTime: row.on_time_label,
      satisfaction: row.satisfaction_label,
      revenueDelta: row.revenue_delta,
      utilizationDelta: row.utilization_delta,
      onTimeDelta: row.on_time_delta,
      satisfactionDelta: row.satisfaction_delta,
      trend: row.trend,
    }])),
    servicePerformance: serviceRows.map((row) => ({
      service: row.service_name,
      orders: row.order_volume_label,
      revenue: row.revenue_label,
      onTime: row.on_time_label,
      contribution: Number(row.contribution_percent),
    })),
    routePerformance: routeRows.map((row) => ({
      route: row.route_label,
      load: Number(row.load_percent),
      score: row.score,
      note: row.note,
    })),
  };
}

export async function readRelationalWorkspaceState(
  key: WorkspaceStateKey,
  queryable: Queryable = getStaffPool(),
): Promise<unknown> {
  switch (key) {
    case "orders": return readOrders(queryable);
    case "dispatch": return readDispatch(queryable);
    case "fleet": return readFleet(queryable);
    case "drivers": return readDrivers(queryable);
    case "ticket-catalog": return readTicketCatalog(queryable);
    case "bookings": return readBookings(queryable);
    case "contract-catalog": return readContracts(queryable, "catalog");
    case "contracts": return readContracts(queryable, "operator");
    case "customers": return listCustomerProfiles();
    case "maintenance": return readMaintenance(queryable);
    case "maintenance-checklists": return readChecklistStore(queryable);
    case "finance": return readFinance(queryable);
    case "paid-invoices": return (await rows(queryable, "SELECT id FROM public.invoices WHERE manually_paid ORDER BY id")).map((row) => row.id);
    case "reports": return readReports(queryable);
  }
}

async function writeOrders(client: PoolClient, data: unknown) {
  const orders = decodeStoredOrders(data);
  if (!orders) throw new ApplicationError("BAD_REQUEST", "Danh sách đơn hàng không hợp lệ.");
  for (const order of orders) {
    await client.query(
      `INSERT INTO public.transport_orders
         (id, organization_id, customer_id, customer_name, service_type, cargo_type, origin,
          destination, distance_label, created_at, pickup_window, sla_deadline, sla_state,
          status, package_count, weight_kg, assignee, note, record_source)
       VALUES ($1, $2, (SELECT id FROM public.customers WHERE display_name = $3 LIMIT 1),
               $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       ON CONFLICT (id) DO UPDATE SET
         customer_id = EXCLUDED.customer_id, customer_name = EXCLUDED.customer_name,
         service_type = EXCLUDED.service_type, cargo_type = EXCLUDED.cargo_type,
         origin = EXCLUDED.origin, destination = EXCLUDED.destination,
         distance_label = EXCLUDED.distance_label, pickup_window = EXCLUDED.pickup_window,
         sla_deadline = EXCLUDED.sla_deadline, sla_state = EXCLUDED.sla_state,
         status = EXCLUDED.status, package_count = EXCLUDED.package_count,
         weight_kg = EXCLUDED.weight_kg, assignee = EXCLUDED.assignee,
         note = EXCLUDED.note, record_source = EXCLUDED.record_source, updated_at = now()
       WHERE public.transport_orders.contact IS NULL`,
      [order.id, ORGANIZATION_ID, order.customerAlias, order.service, order.cargo,
        order.origin, order.destination, order.distanceLabel, order.createdAt, order.pickupWindow,
        order.slaDeadline, order.slaState, order.status, order.packageCount, order.weightKg,
        order.assigneeAlias, order.note, order.source === "seed" ? "seed" : "operator"],
    );
  }
  await client.query("DELETE FROM public.transport_orders WHERE contact IS NULL AND NOT (id = ANY($1::varchar[]))", [orders.map((order) => order.id)]);
}

async function writeDispatch(client: PoolClient, data: unknown) {
  const tasks = decodeStoredDispatchTasks(data);
  if (!tasks) throw new ApplicationError("BAD_REQUEST", "Danh sách điều phối không hợp lệ.");
  for (const task of tasks) {
    // Linked assignments are saved through trip operations with vehicle and shift checks.
    if (task.id.startsWith("DP-TRP-TH-")) continue;
    const current = await client.query("SELECT vehicle_id,driver_id FROM public.dispatch_tasks WHERE id=$1 FOR UPDATE",[task.id]);
    const row=current.rows[0];
    if(!row)throw new ApplicationError("NOT_FOUND","Không tìm thấy lệnh điều phối trong chi nhánh.");
    if(row.vehicle_id===task.vehicleId && row.driver_id===task.driverId)continue;
    const updated=await client.query(`UPDATE public.dispatch_tasks t SET
      vehicle_id=v.id,driver_id=d.id,vehicle_display=v.id||' · '||v.capacity_label,
      driver_display=d.full_name||' · '||d.id,status=$4,risk_level=$5,warnings=$6,updated_at=now()
      FROM public.vehicles v,public.drivers d
      WHERE t.id=$1 AND v.id=$2 AND d.id=$3 AND t.branch_id=v.branch_id AND t.branch_id=d.branch_id
      AND v.retired_at IS NULL AND v.operational_status='Sẵn sàng' AND d.availability='Sẵn sàng'
      AND d.license_expiry>=t.service_date AND t.service_date>=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      AND t.status NOT IN ('Đang chạy','Hoàn tất')`,
      [task.id,task.vehicleId,task.driverId,task.status,task.risk,task.warnings]);
    if(!updated.rowCount)throw new ApplicationError("INVALID_TRANSITION","Kiểm tra trạng thái lệnh, xe và tài xế cùng chi nhánh.");
  }
}

async function writeContracts(client: PoolClient, data: unknown) {
  const requests = decodeCreatedContractRequests(data);
  if (!requests) throw new ApplicationError("BAD_REQUEST", "Danh sách hợp đồng không hợp lệ.");
  await client.query("DELETE FROM public.contract_requests WHERE record_source = 'operator' AND contact IS NULL");
  for (const request of requests) {
    await client.query(
      `INSERT INTO public.contract_requests
         (id, title, customer_group_type, passenger_count, vehicle_type, vehicle_count,
          start_date, end_date, pickup_point, destination, status, account_owner,
          estimated_value, created_label, record_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'operator')
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, updated_at = now()
       WHERE public.contract_requests.contact IS NULL`,
      [request.id, request.title, request.groupType, request.passengerCount, request.vehicleType,
        request.vehicleCount, request.startDate, request.endDate, request.pickup, request.destination,
        request.status, request.owner, request.estimatedValue, request.createdAt],
    );
  }
}

async function writeChecklists(client: PoolClient, data: unknown) {
  const store = decodeChecklistStore(data);
  if (!store) throw new ApplicationError("BAD_REQUEST", "Dữ liệu checklist không hợp lệ.");
  await client.query(
    `UPDATE public.maintenance_checklist_items
        SET is_completed = default_completed,
            completed_at = CASE WHEN default_completed THEN now() ELSE NULL END`,
  );
  for (const [orderId, items] of Object.entries(store)) {
    for (const [itemCode, completed] of Object.entries(items)) {
      await client.query(
        `UPDATE public.maintenance_checklist_items
            SET is_completed = $3,
                completed_at = CASE WHEN $3 THEN now() ELSE NULL END
          WHERE maintenance_order_id = $1 AND item_code = $2`,
        [orderId, itemCode, completed],
      );
    }
  }
}

async function writePaidInvoices(client: PoolClient, data: unknown) {
  const ids = decodePaidInvoiceIds(data);
  if (!ids) throw new ApplicationError("BAD_REQUEST", "Danh sách hóa đơn không hợp lệ.");
  if (ids.length) {
    await client.query(
      "UPDATE public.invoices SET manually_paid = true, paid_at = now(), updated_at = now() WHERE id = ANY($1::varchar[]) AND NOT manually_paid AND original_status <> 'Đã thanh toán'",
      [ids],
    );
  }
}

export async function writeRelationalWorkspaceState(key: WorkspaceStateKey, data: unknown) {
  const actor=await staffIdentity();
  const client = await getWorkspacePool().connect();
  try {
    await client.query("BEGIN");
    await scopeStaff(client,actor);
    switch (key) {
      case "orders": await writeOrders(client, data); break;
      case "dispatch": await writeDispatch(client, data); break;
      case "contracts": await writeContracts(client, data); break;
      case "maintenance-checklists": await writeChecklists(client, data); break;
      case "paid-invoices": await writePaidInvoices(client, data); break;
      default: throw new ApplicationError("BAD_REQUEST", "Phân hệ này chỉ hỗ trợ đọc dữ liệu.");
    }
    const stored = await readRelationalWorkspaceState(key, client);
    await client.query("COMMIT");
    return stored;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
