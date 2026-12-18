import { scopeStaff, staffIdentity } from "./staff-pool.ts";
import "server-only";

import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { CustomerContact } from "../../customer-identity.ts";
import { validPassengerName } from "../../passenger-contact.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

export const customerOrganization = "KSO-TRANSPORT";
export const newCustomerId = () => `KH-${randomBytes(8).toString("hex").toUpperCase()}`;

// Acquire before collecting identities or writing profiles so a checkout cannot race a reassignment.
export async function lockCustomerRegistry(client: PoolClient) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('kumhogo-customer-phones'))");
}

type Db = { query<T extends import("pg").QueryResultRow>(text:string,params:unknown[]):Promise<import("pg").QueryResult<T>> };

const contactColumns = `
  customer.id, coalesce(account.preferred_name, account.display_name, customer.display_name) AS name,
  coalesce(account.email, customer.contact_email) AS email, customer.contact_phone AS phone,
  coalesce(account.address, customer.contact_address) AS address, account.address_point AS "addressPoint",
  CASE WHEN customer.auth_user_id IS NULL THEN 'staff' ELSE 'google' END AS source`;

export async function findCustomerContactByPhone(phone: string, options: { db?: Db; ownerId?: string } = {}) {
  const { rows: [contact] } = await (options.db ?? getWorkspacePool()).query<CustomerContact>(`
    SELECT ${contactColumns}
      FROM public.customer_phone_numbers number
      JOIN public.customers customer ON customer.id = number.customer_id
      LEFT JOIN public.app_user_profiles account ON account.auth_user_id = customer.auth_user_id
      WHERE number.phone = $1 AND customer.organization_id = $2
        AND ($3::uuid IS NULL OR customer.auth_user_id = $3)
  `, [phone, customerOrganization, options.ownerId ?? null]);
  return contact ?? null;
}

export async function findGoogleCustomerIdentity(db: Db, userId: string) {
  const { rows: [customer] } = await db.query<{ id: string }>(
    "SELECT id FROM public.customers WHERE auth_user_id = $1 AND organization_id = $2",
    [userId, customerOrganization],
  );
  return customer?.id ?? null;
}

export async function readGoogleCustomerContacts(userIds: string[]) {
  if (!userIds.length) return new Map<string, CustomerContact>();
  const { rows } = await getWorkspacePool().query<CustomerContact & { user_id: string }>(`
    SELECT ${contactColumns}, customer.auth_user_id AS user_id
      FROM public.customers customer JOIN public.app_user_profiles account ON account.auth_user_id = customer.auth_user_id
      WHERE customer.auth_user_id = ANY($1::uuid[]) AND customer.organization_id = $2
  `, [userIds, customerOrganization]);
  return new Map(rows.map(({ user_id, ...contact }) => [user_id, contact]));
}

function phoneConflict() {
  return new ApplicationError("IDEMPOTENCY_CONFLICT", "Số điện thoại này đã gắn với hồ sơ khác. Vui lòng liên hệ hỗ trợ để đối chiếu.");
}

export async function registerCustomerPhone(client: PoolClient, customerId: string, phone: string) {
  const { rows: [existing] } = await client.query<{ customer_id: string }>(
    "SELECT customer_id FROM public.customer_phone_numbers WHERE phone = $1", [phone],
  );
  if (existing?.customer_id === customerId) return;
  if (existing) throw phoneConflict();
  const duplicate = await client.query("SELECT 1 FROM public.customers WHERE contact_phone = $1 AND id <> $2 LIMIT 1", [phone, customerId]);
  if (duplicate.rowCount) throw phoneConflict();
  await client.query("INSERT INTO public.customer_phone_numbers (phone, customer_id) VALUES ($1, $2)", [phone, customerId]);
}

export async function syncGoogleCustomer(client: PoolClient, userId: string, fields: { name: string; phone: string; address: string }) {
  const { rows: [account] } = await client.query<{ email: string }>(
    "SELECT email FROM public.app_user_profiles WHERE auth_user_id = $1 AND role = 'customer'",
    [userId],
  );
  if (!account) throw new ApplicationError("FORBIDDEN", "Hồ sơ này cần được xác nhận bằng tài khoản Google của hành khách.");
  let customerId = await findGoogleCustomerIdentity(client, userId);
  if (!customerId) {
    const byPhone = await findCustomerContactByPhone(fields.phone, { db: client });
    if (byPhone) {
      // A typed phone alone never transfers ownership of an existing contact or its history.
      if (byPhone.source !== "staff" || byPhone.phone !== fields.phone || !byPhone.email ||
        byPhone.email.toLowerCase() !== account.email.toLowerCase()) throw phoneConflict();
      customerId = byPhone.id;
      await client.query("UPDATE public.customers SET auth_user_id = $2 WHERE id = $1", [customerId, userId]);
    } else {
      customerId = newCustomerId();
      await client.query(`
        INSERT INTO public.customers
          (id, organization_id, auth_user_id, display_name, customer_type, contact_email, contact_address,
           segment, risk_level, satisfaction, last_interaction, account_owner, service_preference)
        VALUES ($1, $2, $3, $4, 'Cá nhân', $5, $6, 'Mới', 'Thấp', 0, '', '', '')
      `, [customerId, customerOrganization, userId, fields.name, account.email, fields.address]);
    }
  }
  await registerCustomerPhone(client, customerId, fields.phone);
  await client.query(`
    UPDATE public.customers SET contact_phone = $2, display_name = $3, contact_email = $4,
           contact_address = $5, updated_at = now() WHERE id = $1
  `, [customerId, fields.phone, fields.name, account.email, fields.address]);
}

export async function getOrCreateCounterContact(client: PoolClient, input: { customerName: string; customerPhone: string; customerEmail?: string }) {
  const existing = await findCustomerContactByPhone(input.customerPhone, { db: client });
  if (existing) return existing;
  if (!validPassengerName(input.customerName)) throw new ApplicationError("VALIDATION_FAILED", "Nhập họ tên hợp lệ để tạo hồ sơ khách tại quầy.");
  const contact: CustomerContact = { id: newCustomerId(), name: input.customerName, phone: input.customerPhone,
    email: input.customerEmail ?? "", address: "", source: "staff" };
  await client.query(`
    INSERT INTO public.customers (id, organization_id, display_name, customer_type, contact_email,
      segment, risk_level, satisfaction, last_interaction, account_owner, service_preference)
    VALUES ($1, $2, $3, 'Cá nhân', $4, 'Mới', 'Thấp', 0, '', '', '')
  `, [contact.id, customerOrganization, contact.name, contact.email]);
  await registerCustomerPhone(client, contact.id, contact.phone);
  await client.query("UPDATE public.customers SET contact_phone = $2 WHERE id = $1", [contact.id, contact.phone]);
  return contact;
}

export async function changeCustomerPhone(id: string, phone: string) {
  const actor=await staffIdentity();
  const client = await getWorkspacePool().connect();
  try {
    await client.query("BEGIN");
    await scopeStaff(client,actor);
    await lockCustomerRegistry(client);
    const { rows: [customer] } = await client.query<{ auth_user_id: string | null; contact_phone: string }>(
      "SELECT auth_user_id, contact_phone FROM public.customers WHERE id = $1 AND organization_id = $2",
      [id, customerOrganization],
    );
    if (!customer) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
    await registerCustomerPhone(client, id, phone);
    if (customer.contact_phone !== phone) {
      await client.query("UPDATE public.customers SET contact_phone = $2, updated_at = now() WHERE id = $1", [id, phone]);
    }
    if (customer.auth_user_id) {
      await client.query("UPDATE public.app_user_profiles SET phone = $2, updated_at = now() WHERE auth_user_id = $1 AND phone IS DISTINCT FROM $2",
        [customer.auth_user_id, phone]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
