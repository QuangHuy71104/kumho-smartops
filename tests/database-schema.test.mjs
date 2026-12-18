import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import {
  auditEvents,
  cargoOrderContacts,
  cargoOrderEvents,
  cargoOrders,
  cargoPackages,
  drivers,
  idempotencyKeys,
  legacyWorkspaceStates,
  locations,
  organizations,
  outboxMessages,
  principals,
  vehicles,
  relationalContractRequests,
  relationalDispatchTasks,
  relationalDrivers,
  relationalInvoices,
  relationalMaintenanceOrders,
  relationalOrganizations,
  relationalTicketBookings,
  relationalTicketRoutes,
  relationalTicketTrips,
  relationalVehicles,
  roleNotifications,
  transportOrders,
  workItemComments,
  workItemEvents,
  workItems,
} from "../db/schema.ts";

const root = process.cwd();
const migrationRoot = join(root, "db", "migrations");
const seedPath = join(root, "db", "seeds", "dev", "001_synthetic_pilot.sql");
const runtimeGrantPath = join(root, "db", "admin", "grant_runtime_role.sql");

const expectedMigrations = [
  "0001_extensions_org_iam.sql",
  "0002_fleet_workforce.sql",
  "0003_cargo_dispatch.sql",
  "0004_platform_audit_reporting_rls.sql",
  "0005_workspace_state.sql",
  "0006_relational_operations.sql",
  "0007_role_work_center.sql",
  "0008_live_transport_simulation.sql",
  "0009_customer_booking_portal.sql",
  "0010_manager_portal.sql",
  "0011_weekly_passenger_timetable.sql",
  "0012_ticket_vehicle_layouts.sql",
  "0013_passenger_profile_details.sql",
  "0014_passenger_order_payments.sql",
  "0015_passenger_ticket_refunds.sql",
  "0016_passenger_boarding_passes.sql",
  "0017_passenger_demo_payments.sql",
  "0018_passenger_vnpay_sandbox.sql",
  "0019_passenger_transfers_and_parcels.sql",
  "0020_require_passenger_booking_for_seat_holds.sql",
  "0021_customer_profiles_and_feedback.sql",
  "0022_passenger_contact_and_locations.sql",
  "0023_customer_phone_registry.sql",
  "0024_operational_contacts_and_driver_shifts.sql",
  "0025_demo_activity_and_trip_crews.sql",
  "0026_automatic_passenger_bookings.sql",
  "0027_support_tracking_and_managed_timetable.sql",
  "0028_published_departure_uniqueness.sql",
  "0029_staff_roles.sql",
  "0030_transport_operations.sql",
  "0031_branch_departure_mail.sql",
];

async function readMigration(name) {
  return readFile(join(migrationRoot, name), "utf8");
}

test("database migrations have a deterministic PostgreSQL transaction order", async () => {
  const migrations = (await readdir(migrationRoot)).filter((file) => file.endsWith(".sql")).sort();
  assert.deepEqual(migrations, expectedMigrations);

  for (const migration of migrations) {
    const sql = await readMigration(migration);
    assert.match(sql, /^-- KSOps migration \d{4}:/);
    assert.match(sql, /\bBEGIN;/);
    assert.match(sql, /\bCOMMIT;\s*$/);
    assert.doesNotMatch(sql, /DROP\s+(TABLE|SCHEMA|DATABASE)/i);
  }
});

test("live transport migration rolls schedules and operational states in Vietnam time", async () => {
  const sql = await readMigration(expectedMigrations[7]);
  assert.match(sql, /refresh_live_transport_operations/);
  assert.match(sql, /Asia\/Ho_Chi_Minh/);
  assert.match(sql, /generate_series\(local_day, local_day \+ 6/);
  assert.match(sql, /customer_phone varchar\(32\)/);
  assert.match(sql, /payment_method varchar\(24\)/);
  assert.match(sql, /'\*\/5 \* \* \* \*'/);
});

test("customer portal migration separates Google customers from promoted admins", async () => {
  const sql = await readMigration(expectedMigrations[8]);
  for (const table of ["app_user_profiles", "passenger_booking_orders", "passenger_booking_order_items"]) {
    assert.match(sql, new RegExp(`CREATE TABLE public\\.${table}`));
  }
  assert.match(sql, /role IN \('customer', 'admin'\)/);
  assert.match(sql, /promote_user_to_admin/);
  assert.match(sql, /ON auth\.users/);
  assert.match(sql, /FORCE ROW LEVEL SECURITY/g);
});

test("organization and IAM tables enforce tenant-safe role scopes", async () => {
  const sql = await readMigration(expectedMigrations[0]);

  for (const schema of ["org", "iam", "iam_private"]) {
    assert.match(sql, new RegExp(`CREATE SCHEMA IF NOT EXISTS ${schema.replace("_", "_")}`));
  }

  assert.match(sql, /CREATE TABLE org\.organization/);
  assert.match(sql, /CREATE TABLE org\.branch/);
  assert.match(sql, /CREATE TABLE iam\.principal/);
  assert.match(sql, /CREATE TABLE iam\.role_permission/);
  assert.match(sql, /CREATE TABLE iam\.access_scope/);
  assert.match(sql, /CREATE TABLE iam\.principal_role_scope/);
  assert.match(sql, /UNIQUE \(organization_id, id\)/);
  assert.match(sql, /FOREIGN KEY \(organization_id, parent_branch_id\)[\s\S]*REFERENCES org\.branch\(organization_id, id\)/);
  assert.match(sql, /principal_role_scope_no_overlap[\s\S]*EXCLUDE USING gist[\s\S]*valid_during WITH &&/);
  assert.match(sql, /subject_hmac bytea NOT NULL CHECK \(octet_length\(subject_hmac\) = 32\)/);
  assert.doesNotMatch(sql, /\b(password|access_token|refresh_token)\b/i);
});

test("fleet, driver, cargo, and dispatch references cannot cross organizations", async () => {
  const [fleetSql, domainSql] = await Promise.all([
    readMigration(expectedMigrations[1]),
    readMigration(expectedMigrations[2]),
  ]);

  assert.match(fleetSql, /CREATE TABLE fleet\.vehicle/);
  assert.match(fleetSql, /CREATE TABLE workforce\.driver/);
  assert.match(fleetSql, /registration_ciphertext bytea NOT NULL/);
  assert.match(fleetSql, /license_number_ciphertext bytea NOT NULL/);
  assert.match(fleetSql, /FOREIGN KEY \(organization_id, home_branch_id\)[\s\S]*REFERENCES org\.branch\(organization_id, id\)/);

  assert.match(domainSql, /CREATE TABLE cargo\.cargo_order/);
  assert.match(domainSql, /CREATE TABLE cargo\.cargo_package/);
  assert.match(domainSql, /CREATE TABLE cargo\.cargo_order_event/);
  assert.match(domainSql, /FOREIGN KEY \(organization_id, cargo_order_id\)[\s\S]*REFERENCES cargo\.cargo_order\(organization_id, id\)/);
  assert.match(domainSql, /version bigint NOT NULL DEFAULT 1 CHECK \(version > 0\)/);
  assert.match(domainSql, /UNIQUE \(organization_id, cargo_order_id, aggregate_version\)/);
  assert.match(domainSql, /sender_contact_ciphertext bytea NOT NULL/);
  assert.match(domainSql, /receiver_contact_ciphertext bytea NOT NULL/);
});

test("dispatch has database-enforced vehicle and driver overlap protection", async () => {
  const [foundationSql, sql] = await Promise.all([
    readMigration(expectedMigrations[0]),
    readMigration(expectedMigrations[2]),
  ]);

  assert.match(foundationSql, /CREATE EXTENSION IF NOT EXISTS btree_gist/);
  assert.match(sql, /CONSTRAINT assignment_vehicle_no_overlap[\s\S]*vehicle_id WITH =[\s\S]*duty_period WITH &&/);
  assert.match(sql, /CONSTRAINT assignment_driver_no_overlap[\s\S]*driver_id WITH =[\s\S]*duty_period WITH &&/);
  assert.match(sql, /WHERE \(status IN \('proposed', 'confirmed', 'in_progress'\)\)/);
  assert.match(sql, /dispatch_assignment_one_active_task_idx/);
  assert.match(sql, /lower_inc\(duty_period\) AND NOT upper_inc\(duty_period\)/);
  assert.match(sql, /enforce_assignment_task_bounds/);
  assert.match(sql, /NEW\.duty_period <@ task_period/);
  assert.match(sql, /enforce_task_assignment_bounds/);
});

test("audit, idempotency, outbox, projections, and RLS include safety guards", async () => {
  const sql = await readMigration(expectedMigrations[3]);

  assert.match(sql, /UNIQUE \(organization_id, principal_id, operation, key_hmac\)/);
  assert.match(sql, /request_hash bytea NOT NULL CHECK \(octet_length\(request_hash\) = 32\)/);
  assert.match(sql, /safe_response IS NULL OR octet_length\(safe_response::text\) <= 32768/);
  assert.match(sql, /CREATE TABLE platform\.outbox_message/);
  assert.match(sql, /aggregate_version,[\s\S]*event_type[\s\S]*\),/);
  assert.match(sql, /CREATE TRIGGER audit_event_immutable[\s\S]*BEFORE UPDATE OR DELETE/);
  assert.match(sql, /CREATE TRIGGER cargo_order_event_immutable[\s\S]*BEFORE UPDATE OR DELETE/);
  assert.match(sql, /REVOKE UPDATE, DELETE ON audit\.audit_event FROM PUBLIC/);

  assert.match(sql, /CREATE TABLE reporting\.ops_work_item/);
  assert.match(sql, /source_version bigint NOT NULL CHECK \(source_version > 0\)/);
  assert.match(sql, /projected_at timestamptz NOT NULL DEFAULT now\(\)/);
  assert.doesNotMatch(
    sql.slice(sql.indexOf("CREATE TABLE reporting.ops_work_item"), sql.indexOf("CREATE TABLE reporting.ops_metric_bucket")),
    /ciphertext|phone|email|address/i,
  );

  assert.match(sql, /current_setting\('app\.organization_id', true\)/);
  assert.match(sql, /current_setting\('app\.principal_id', true\)/);
  assert.match(sql, /ALTER TABLE org\.organization FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /CREATE POLICY tenant_isolation ON org\.organization/);
  assert.match(sql, /FOREACH target_table IN ARRAY/);
  for (const table of [
    "'cargo.cargo_order'::regclass",
    "'dispatch.dispatch_assignment'::regclass",
    "'audit.audit_event'::regclass",
    "'cargo_private.order_contact'::regclass",
  ]) {
    assert.ok(sql.includes(table), `RLS closed list is missing ${table}`);
  }
});

test("workspace state is bounded, private, and migration-managed", async () => {
  const sql = await readMigration(expectedMigrations[4]);
  assert.match(sql, /CREATE TABLE platform\.workspace_state/);
  assert.match(sql, /payload jsonb NOT NULL/);
  assert.match(sql, /version bigint NOT NULL DEFAULT 1 CHECK \(version > 0\)/);
  assert.match(sql, /octet_length\(payload::text\) <= 524288/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE platform\.workspace_state FROM PUBLIC/);
});

test("presentation data is normalized into guarded public business tables", async () => {
  const sql = await readMigration(expectedMigrations[5]);
  for (const table of [
    "organizations", "branches", "customers", "vehicles", "drivers",
    "transport_orders", "dispatch_tasks", "ticket_routes", "ticket_trips",
    "ticket_bookings", "booking_seats", "contract_requests",
    "maintenance_orders", "maintenance_checklist_items", "invoices",
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE public\\.${table}`));
  }
  assert.match(sql, /REFERENCES public\.customers\(id\)/);
  assert.match(sql, /REFERENCES public\.vehicles\(id\)/);
  assert.match(sql, /REFERENCES public\.ticket_trips\(id\)/);
  assert.match(sql, /REFERENCES public\.maintenance_orders\(id\) ON DELETE CASCADE/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /ALTER TABLE platform\.workspace_state RENAME TO legacy_workspace_state/);
});

test("role work center has guarded queues, timelines, notifications, and IAM vocabulary", async () => {
  const sql = await readMigration(expectedMigrations[6]);
  for (const table of [
    "work_items",
    "work_item_comments",
    "work_item_events",
    "role_notifications",
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE public\\.${table}`));
    assert.ok(sql.includes(`'public.${table}'::regclass`), `${table} is missing from the RLS closed list`);
  }
  assert.match(sql, /REFERENCES public\.organizations\(id\)/);
  assert.match(sql, /REFERENCES public\.work_items\(id\) ON DELETE CASCADE/);
  assert.match(sql, /work_items_role_queue_idx/);
  assert.match(sql, /role_notifications_unread_idx/);
  assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  for (const permission of [
    "work-item:read",
    "work-item:update",
    "work-item:approve",
    "work-item:audit",
  ]) {
    assert.ok(sql.includes(`'${permission}'`), `migration is missing ${permission}`);
  }
});

test("Drizzle runtime mappings retain migration schema and table names", () => {
  const expectedTables = new Map([
    [organizations, ["org", "organization"]],
    [locations, ["org", "location"]],
    [principals, ["iam", "principal"]],
    [vehicles, ["fleet", "vehicle"]],
    [drivers, ["workforce", "driver"]],
    [cargoOrders, ["cargo", "cargo_order"]],
    [cargoPackages, ["cargo", "cargo_package"]],
    [cargoOrderContacts, ["cargo_private", "order_contact"]],
    [cargoOrderEvents, ["cargo", "cargo_order_event"]],
    [auditEvents, ["audit", "audit_event"]],
    [idempotencyKeys, ["platform", "idempotency_key"]],
    [outboxMessages, ["platform", "outbox_message"]],
    [legacyWorkspaceStates, ["platform", "legacy_workspace_state"]],
  ]);

  for (const [table, [schema, name]] of expectedTables) {
    const config = getTableConfig(table);
    assert.equal(config.schema, schema);
    assert.equal(config.name, name);
    if (name !== "organization" && name !== "legacy_workspace_state") {
      assert.ok(config.columns.some((column) => column.name === "organization_id"));
    }
  }

  for (const [table, name] of [
    [relationalOrganizations, "organizations"],
    [relationalVehicles, "vehicles"],
    [relationalDrivers, "drivers"],
    [transportOrders, "transport_orders"],
    [relationalDispatchTasks, "dispatch_tasks"],
    [relationalTicketRoutes, "ticket_routes"],
    [relationalTicketTrips, "ticket_trips"],
    [relationalTicketBookings, "ticket_bookings"],
    [relationalContractRequests, "contract_requests"],
    [relationalMaintenanceOrders, "maintenance_orders"],
    [relationalInvoices, "invoices"],
    [workItems, "work_items"],
    [workItemComments, "work_item_comments"],
    [workItemEvents, "work_item_events"],
    [roleNotifications, "role_notifications"],
  ]) {
    const config = getTableConfig(table);
    assert.equal(config.schema, undefined);
    assert.equal(config.name, name);
  }

  const cargoConfig = getTableConfig(cargoOrders);
  for (const column of ["public_code", "status", "version", "sla_due_at"]) {
    assert.ok(cargoConfig.columns.some((candidate) => candidate.name === column));
  }

  const workItemConfig = getTableConfig(workItems);
  for (const column of [
    "organization_id", "module", "work_kind", "priority", "status",
    "assigned_role", "origin_role", "due_at", "version",
  ]) {
    assert.ok(workItemConfig.columns.some((candidate) => candidate.name === column));
  }
  assert.ok(workItemConfig.foreignKeys.some((foreignKey) => foreignKey.reference().foreignTable === relationalOrganizations));

  for (const table of [workItemComments, workItemEvents, roleNotifications]) {
    const config = getTableConfig(table);
    assert.ok(config.foreignKeys.some((foreignKey) => foreignKey.reference().foreignTable === workItems));
  }
});

test("development seed is deterministic, synthetic-only, and dual guarded", async () => {
  const seed = await readFile(seedPath, "utf8");

  assert.match(seed, /SYNTHETIC DEVELOPMENT DATA ONLY/);
  assert.match(seed, /current_setting\('ksops\.environment', true\) IS DISTINCT FROM 'development'/);
  assert.match(seed, /current_setting\('ksops\.allow_synthetic_seed', true\) IS DISTINCT FROM 'yes'/);
  assert.match(seed, /RAISE EXCEPTION 'synthetic seed refused/);
  assert.match(seed, /SELECT set_config\('app\.organization_id'/);
  assert.match(seed, /SELECT set_config\('app\.principal_id'/);
  assert.ok((seed.match(/ON CONFLICT DO NOTHING/g) ?? []).length >= 15);
  assert.doesNotMatch(seed, /\b(?:0?\d{9,10})\b/);
  assert.doesNotMatch(seed, /\b(?:password|secret|access[_-]?token|refresh[_-]?token)\b/i);
  assert.doesNotMatch(seed, /(?:\d{1,3}\.){3}\d{1,3}/);
});

test("runtime database role is granted only the pilot's reviewed privileges", async () => {
  const grants = await readFile(runtimeGrantPath, "utf8");

  assert.match(grants, /REVOKE ALL PRIVILEGES ON ALL TABLES/u);
  assert.match(grants, /GRANT SELECT ON TABLE public\.ksops_schema_migration/u);
  assert.match(grants, /GRANT INSERT, UPDATE ON TABLE cargo\.cargo_order/u);
  assert.match(grants, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE platform\.idempotency_key/u);
  assert.match(grants, /GRANT INSERT ON TABLE audit\.audit_event/u);
  assert.doesNotMatch(grants, /GRANT ALL|CREATEDB|CREATEROLE|SUPERUSER|PASSWORD/u);
});
