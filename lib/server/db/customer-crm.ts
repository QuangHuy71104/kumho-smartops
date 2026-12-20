import { scopeStaff, getStaffPool, staffIdentity } from "./staff-pool.ts";
import "server-only";
import { practiceSelected } from "./practice.ts";

import { createHash, randomBytes } from "node:crypto";
import { OPERATING_TIME_ZONE, operatingDate } from "../../../app/_lib/operating-time.ts";
import { CRM_PROFILE_ID, SURVEY_DAYS, measureCustomer, type CrmFeedback, type CrmInvoice, type CrmTransaction,
  type CustomerFields, type CustomerListItem, type CustomerProfile } from "../../../app/khach-hang/_lib/customer-insights.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
import { customerOrganization, lockCustomerRegistry, newCustomerId, registerCustomerPhone } from "./customer-identity.ts";
import { primaryVNPayCheckoutEnabled } from "../payments/vnpay-google-session.ts";
import { requestVNPayBookings } from "../payments/vnpay-manager-bookings.ts";

const organizationId = customerOrganization;
type CustomerRow = Omit<CustomerProfile, "lastActivity" | "transactions" | "insights">;
type TransactionRow = CrmTransaction & { customerId: string };
type InvoiceRow = CrmInvoice & { customerId: string };
type FeedbackRow = CrmFeedback & { customerId: string };

const ledger = `
  WITH profiles AS (
    SELECT id, auth_user_id FROM public.customers
    WHERE organization_id = $1 AND ($2::text IS NULL OR id = $2)
  ), web_orders AS (
    SELECT profile.id AS customer_id, purchase.id AS order_id
    FROM profiles profile JOIN public.passenger_booking_orders purchase ON purchase.auth_user_id = profile.auth_user_id
    UNION ALL
    SELECT profile.id, purchase.id
    FROM profiles profile JOIN public.ticket_bookings booking ON booking.customer_profile_id = profile.id
    JOIN public.passenger_booking_orders purchase ON purchase.id = booking.customer_order_id AND purchase.automatic_slot IS NOT NULL
  ), activity AS (
    SELECT profile.id AS customer_id, 'crm:' || orders.id AS key, orders.id, orders.service_date,
           orders.service_name, orders.route_label, orders.order_value, orders.status
      FROM profiles profile JOIN public.customer_orders orders ON orders.customer_id = profile.id
    UNION ALL
    SELECT profile.id, 'cargo:' || cargo.id, cargo.id, (cargo.created_at AT TIME ZONE $3)::date,
           cargo.service_type, cargo.origin || ' → ' || cargo.destination,
           COALESCE((SELECT sum(invoice.amount) FROM public.invoices invoice
                      WHERE invoice.customer_id = profile.id AND invoice.reference_code = cargo.id), 0),
           CASE WHEN cargo.status = 'Hoàn tất' THEN 'Hoàn tất' ELSE 'Đang phục vụ' END
      FROM profiles profile JOIN public.transport_orders cargo ON cargo.customer_id = profile.id
     WHERE NOT EXISTS (SELECT 1 FROM public.customer_orders orders WHERE orders.id = cargo.id)
    UNION ALL
    SELECT web_orders.customer_id, 'ticket:' || purchase.id, purchase.id, (purchase.created_at AT TIME ZONE $3)::date,
           'Vé hành khách', legs.route_label, COALESCE(legs.active_total, purchase.total_amount),
           CASE WHEN purchase.status = 'Đã hủy' THEN 'Đã hủy'
                WHEN purchase.status = 'Đã xác nhận' AND legs.last_arrival <= statement_timestamp() AT TIME ZONE $3
                  THEN 'Hoàn tất' ELSE 'Đang phục vụ' END
      FROM web_orders
      JOIN public.passenger_booking_orders purchase ON purchase.id = web_orders.order_id
      JOIN LATERAL (
        SELECT string_agg(DISTINCT item.route_label, ' · ') AS route_label,
               sum(item.line_total) FILTER (WHERE booking.status = 'Đã giữ chỗ') AS active_total,
               max(item.service_date + trip.arrival_time +
                 CASE WHEN trip.arrival_time < trip.departure_time THEN interval '1 day' ELSE interval '0' END)
                 FILTER (WHERE booking.status = 'Đã giữ chỗ') AS last_arrival
          FROM public.passenger_booking_order_items item
          JOIN public.ticket_trips trip ON trip.id = item.trip_id
          LEFT JOIN public.ticket_bookings booking ON booking.customer_order_id = purchase.id AND booking.trip_id = item.trip_id
         WHERE item.order_id = purchase.id
      ) legs ON legs.route_label IS NOT NULL
     WHERE NOT EXISTS (SELECT 1 FROM public.customer_orders orders WHERE orders.id = purchase.id)
    UNION ALL
    SELECT profile.id, 'counter:' || booking.id, booking.id, booking.service_date,
           'Vé tại quầy / đại lý', booking.route_label, booking.total_amount,
           CASE WHEN booking.status = 'Đã hủy' THEN 'Đã hủy'
                WHEN booking.payment_status = 'Đã thanh toán' AND booking.service_date + trip.arrival_time
                  + CASE WHEN trip.arrival_time < trip.departure_time THEN interval '1 day' ELSE interval '0' END
                  <= statement_timestamp() AT TIME ZONE $3 THEN 'Hoàn tất'
                ELSE 'Đang phục vụ' END
      FROM profiles profile JOIN public.ticket_bookings booking ON booking.customer_profile_id = profile.id
      JOIN public.ticket_trips trip ON trip.id = booking.trip_id
     WHERE booking.customer_order_id IS NULL AND booking.booking_channel <> 'Website'
  )`;

async function readMainTransactions(id?: string, survey=false): Promise<TransactionRow[]> {
  const { rows } = await (survey?getWorkspacePool():getStaffPool()).query<Omit<TransactionRow, "value"> & { value: string }>(
    `${ledger}
     SELECT activity.customer_id AS "customerId", activity.key, activity.id, service_date::text AS date,
            service_name AS service, route_label AS route, order_value::text AS value, status, feedback.rating
       FROM activity LEFT JOIN public.customer_service_feedback feedback
         ON feedback.transaction_key = activity.key AND feedback.customer_id = activity.customer_id
      ORDER BY service_date DESC, activity.key DESC`, [organizationId, id ?? null, OPERATING_TIME_ZONE],
  );
  return rows.map((row) => ({ ...row, value: Number(row.value) }));
}

async function readVNPayTransactions(id?: string,survey=false): Promise<TransactionRow[]> {
  if (!primaryVNPayCheckoutEnabled() || (!survey && (await practiceSelected() || (await staffIdentity()).role!=="manager"))) return [];
  const pool = survey?getWorkspacePool():getStaffPool();
  const { rows: owners } = await pool.query<{ id: string; auth_user_id: string }>(
    "SELECT id, auth_user_id FROM public.customers WHERE organization_id = $1 AND ($2::text IS NULL OR id = $2) AND auth_user_id IS NOT NULL",
    [organizationId, id ?? null],
  );
  if (!owners.length) return [];
  const customerByOwner = new Map(owners.map((customer) => [customer.auth_user_id, customer.id]));
  const bookings = await requestVNPayBookings({ action: "list" }).catch(() => []);
  const eligible = bookings.filter(({ customerOrderId, googleOwnerId }) => customerOrderId && googleOwnerId && customerByOwner.has(googleOwnerId));
  const orders = Map.groupBy(eligible, ({ googleOwnerId, customerOrderId }) => `${googleOwnerId}:${customerOrderId}`);
  if (!orders.size) return [];
  const { rows: feedback } = await pool.query<{ customer_id: string; transaction_key: string; rating: number | null }>(`
    SELECT customer_id, transaction_key, rating FROM public.customer_service_feedback WHERE transaction_key = ANY($1::text[])
  `, [[...new Set(eligible.map(({ customerOrderId }) => `vnpay:${customerOrderId}`))]]);
  const ratings = new Map(feedback.map((row) => [`${row.customer_id}:${row.transaction_key}`, row.rating]));
  const now = Date.now();
  return [...orders.values()].flatMap((legs) => {
    const [first] = legs;
    const customerId = first.googleOwnerId && customerByOwner.get(first.googleOwnerId);
    const orderId = first.customerOrderId;
    if (!customerId || !orderId) return [];
    const active = legs.filter(({ status }) => status !== "Đã hủy");
    const key = `vnpay:${orderId}`;
    const completed = active.every(({ paymentStatus, arrivesAt }) => paymentStatus === "Đã thanh toán" && arrivesAt != null && arrivesAt <= now);
    return [{
      customerId, key, id: orderId, date: operatingDate(new Date(first.createdAt)), service: "Vé hành khách · VNPay",
      route: [...new Set(legs.map(({ routeLabel }) => routeLabel))].join(" · "),
      value: (active.length ? active : legs).reduce((total, { total: amount }) => total + amount, 0),
      status: !active.length ? "Đã hủy" : completed ? "Hoàn tất" : "Đang phục vụ",
      rating: ratings.get(`${customerId}:${key}`) ?? null,
    }];
  });
}

async function readTransactions(id?: string,survey=false) {
  const [main, online] = await Promise.all([readMainTransactions(id,survey), readVNPayTransactions(id,survey)]);
  return [...main, ...online].sort((left, right) => right.date.localeCompare(left.date) || right.key.localeCompare(left.key));
}

async function readProfiles(id?: string): Promise<CustomerProfile[]> {
  const pool = getStaffPool();
  const args = [organizationId, id ?? null];
  const [profileRows, orders, invoiceRows, feedbackRows] = await Promise.all([
    pool.query<CustomerRow>(`SELECT customer.id,
       coalesce(account.preferred_name, account.display_name, customer.display_name) AS "displayName", customer.customer_type AS type,
       coalesce(account.email, customer.contact_email) AS email, customer.contact_phone AS phone,
       coalesce(account.address, customer.contact_address) AS address, customer.account_owner AS owner,
       customer.service_preference AS "servicePreference", customer.note,
       CASE WHEN customer.auth_user_id IS NULL THEN 'staff' ELSE 'google' END AS source,
       account.birth_date::text AS "birthDate", account.gender, account.occupation,
       (customer.created_at AT TIME ZONE $3)::date::text AS "createdDate",
       ARRAY(SELECT tag FROM public.customer_tags WHERE customer_id = customer.id ORDER BY tag) AS tags,
       coalesce((SELECT json_agg(json_build_object('phone', number.phone, 'addedDate', (number.added_at AT TIME ZONE $3)::date)
         ORDER BY number.added_at DESC, number.phone) FROM public.customer_phone_numbers number WHERE number.customer_id = customer.id), '[]') AS "phoneHistory"
      FROM public.customers customer
      LEFT JOIN public.app_user_profiles account ON account.auth_user_id = customer.auth_user_id
      WHERE customer.organization_id = $1 AND ($2::text IS NULL OR customer.id = $2)
      ORDER BY customer.created_at DESC, customer.id`, [...args, OPERATING_TIME_ZONE]),
    readTransactions(id),
    pool.query<InvoiceRow>(`SELECT invoice.customer_id AS "customerId", due_date::text AS "dueDate",
       (original_status = 'Đã thanh toán' OR manually_paid) AS paid
      FROM public.invoices invoice JOIN public.customers customer ON customer.id = invoice.customer_id
      WHERE customer.organization_id = $1 AND ($2::text IS NULL OR customer.id = $2)`, args),
    pool.query<FeedbackRow>(`SELECT feedback.customer_id AS "customerId", rating,
       (rated_at AT TIME ZONE $3)::date::text AS date
      FROM public.customer_service_feedback feedback JOIN public.customers customer ON customer.id = feedback.customer_id
      WHERE customer.organization_id = $1 AND ($2::text IS NULL OR customer.id = $2) AND rating IS NOT NULL`,
    [...args, OPERATING_TIME_ZONE]),
  ]);
  const today = operatingDate();
  return profileRows.rows.map((profile) => {
    const transactions = orders.filter((order) => order.customerId === profile.id);
    const invoices = invoiceRows.rows.filter((invoice) => invoice.customerId === profile.id);
    const feedback = feedbackRows.rows.filter((reply) => reply.customerId === profile.id);
    const lastActivity = [profile.createdDate, ...transactions.map(({ date }) => date), ...feedback.map(({ date }) => date)].sort().at(-1) ?? profile.createdDate;
    return { ...profile, lastActivity, transactions, insights: measureCustomer(transactions, invoices, feedback, today) };
  });
}

export async function listCustomerProfiles(): Promise<CustomerListItem[]> {
  return (await readProfiles()).map(({ id, displayName, type, email, phone, owner, source, phoneHistory, insights }) => {
    const { segment, risk, satisfaction, completedCount, completedValue, feedbackCount, feedbackTotal } = insights;
    return { id, displayName, type, email, phone, owner, source, phoneHistory, segment, risk, satisfaction, completedCount, completedValue, feedbackCount, feedbackTotal };
  });
}

export async function getCustomerProfile(id: string) {
  if (!CRM_PROFILE_ID.test(id)) return null;
  return (await readProfiles(id))[0] ?? null;
}

export async function saveCustomerProfile(fields: CustomerFields, existingId?: string) {
  const actor=await staffIdentity();
  const client = await getWorkspacePool().connect();
  const id = existingId ?? newCustomerId();
  try {
    await client.query("BEGIN");
    await scopeStaff(client,actor);
    await lockCustomerRegistry(client);
    const values = [id, organizationId, fields.displayName, fields.type, fields.email, fields.phone,
      fields.address, fields.owner, fields.servicePreference, fields.note];
    if (existingId) {
      const { rows: [customer] } = await client.query<{ auth_user_id: string | null; contact_phone: string }>(
        "SELECT auth_user_id, contact_phone FROM public.customers WHERE id = $1 AND organization_id = $2", [id, organizationId]);
      if (!customer) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
      if (customer.auth_user_id) throw new ApplicationError("FORBIDDEN", "Khách quản lý thông tin hồ sơ Google của mình. Dùng chức năng thay đổi số điện thoại khi cần.");
      if (customer.contact_phone !== fields.phone) throw new ApplicationError("INVALID_TRANSITION", "Dùng chức năng Thay đổi số điện thoại để giữ lịch sử hồ sơ.");
      const result = await client.query(`UPDATE public.customers SET display_name = $3, customer_type = $4,
        contact_email = $5, contact_phone = $6, contact_address = $7, account_owner = $8,
        service_preference = $9, note = $10, updated_at = now() WHERE id = $1 AND organization_id = $2`, values);
      if (!result.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
    } else {
      if (!fields.phone) throw new ApplicationError("VALIDATION_FAILED", "Nhập số điện thoại trước khi tạo hồ sơ khách hàng.");
      await client.query(`INSERT INTO public.customers
        (id, organization_id, display_name, customer_type, contact_email, contact_phone, contact_address, account_owner,
         service_preference, note, segment, risk_level, satisfaction, last_interaction)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Mới','Thấp',0,'')`, values);
      await registerCustomerPhone(client, id, fields.phone);
    }
    await client.query("DELETE FROM public.customer_tags WHERE customer_id = $1 AND tag <> ALL($2::varchar[])", [id, fields.tags]);
    await client.query(`INSERT INTO public.customer_tags (customer_id, tag)
      SELECT $1, unnest($2::varchar[]) ON CONFLICT (customer_id, tag) DO NOTHING`, [id, fields.tags]);
    await client.query("COMMIT");
    return id;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function surveyHash(token: string) {
  return createHash("sha256").update(token).digest();
}

export async function inviteCustomerFeedback(id: string, transaction: string, managerId: string) {
  const order = (await readTransactions(id)).find(({ key }) => key === transaction);
  if (!order || order.status !== "Hoàn tất") {
    throw new ApplicationError("INVALID_TRANSITION", "Chỉ tạo khảo sát cho giao dịch đã hoàn tất của khách hàng này.");
  }
  const token = randomBytes(32).toString("hex");
  const result = await getStaffPool().query(`INSERT INTO public.customer_service_feedback
    (customer_id, transaction_key, token_hash, issued_by, expires_at)
    VALUES ($1, $2, $3, $4, now() + $5 * interval '1 day')
    ON CONFLICT (transaction_key) DO UPDATE SET token_hash = EXCLUDED.token_hash, issued_by = EXCLUDED.issued_by,
      issued_at = now(), expires_at = EXCLUDED.expires_at
    WHERE customer_service_feedback.customer_id = EXCLUDED.customer_id AND customer_service_feedback.rating IS NULL`,
  [id, transaction, surveyHash(token), managerId, SURVEY_DAYS]);
  if (!result.rowCount) throw new ApplicationError("INVALID_TRANSITION", "Giao dịch đã có phản hồi hoặc đã có liên kết khảo sát.");
  return token;
}

export async function customerFeedbackState(token: string) {
  const { rows: [survey] } = await getWorkspacePool().query<{ submitted: boolean; expired: boolean }>(
    `SELECT rating IS NOT NULL AS submitted, expires_at <= now() AS expired
       FROM public.customer_service_feedback WHERE token_hash = $1`, [surveyHash(token)],
  );
  return survey?.submitted ? "submitted" : survey && !survey.expired ? "open" : "unavailable";
}

export async function submitCustomerFeedback(token: string, rating: number) {
  const { rows: [survey] } = await getWorkspacePool().query<{ customer_id: string; transaction_key: string }>(
    `SELECT customer_id, transaction_key FROM public.customer_service_feedback
     WHERE token_hash = $1 AND rating IS NULL AND expires_at > now()`, [surveyHash(token)],
  );
  const order = survey && (await readTransactions(survey.customer_id,true)).find(({ key }) => key === survey.transaction_key);
  if (order?.status !== "Hoàn tất") return false;
  const result = await getWorkspacePool().query(`UPDATE public.customer_service_feedback SET rating = $2, rated_at = now()
    WHERE token_hash = $1 AND rating IS NULL AND expires_at > now()`, [surveyHash(token), rating]);
  return !!result.rowCount;
}
