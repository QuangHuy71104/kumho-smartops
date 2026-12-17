import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Drizzle mappings for cargo and the relational operating tables.
 *
 * Handwritten SQL migrations remain authoritative for RLS, GiST exclusion
 * constraints, immutable triggers, and provider provisioning. Keep column and
 * table names here synchronized with db/migrations rather than generating a
 * replacement migration from this file without review.
 */

export const orgSchema = pgSchema("org");
export const iamSchema = pgSchema("iam");
export const fleetSchema = pgSchema("fleet");
export const workforceSchema = pgSchema("workforce");
export const cargoSchema = pgSchema("cargo");
export const cargoPrivateSchema = pgSchema("cargo_private");
export const platformSchema = pgSchema("platform");
export const auditSchema = pgSchema("audit");

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const mutableTimestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const eventTimestamp = () => timestamp("occurred_at", { withTimezone: true }).notNull();

export const organizations = orgSchema.table(
  "organization",
  {
    id: uuid("id").primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    legalName: varchar("legal_name", { length: 180 }).notNull(),
    defaultTimezone: varchar("default_timezone", { length: 64 })
      .notNull()
      .default("Asia/Ho_Chi_Minh"),
    status: varchar("status", { length: 20, enum: ["active", "suspended"] })
      .notNull()
      .default("active"),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    uniqueIndex("organization_code_unique_ci").on(sql`lower(${table.code})`),
    check("organization_version_positive", sql`${table.version} > 0`),
  ],
);

export const branches = orgSchema.table(
  "branch",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    parentBranchId: uuid("parent_branch_id"),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    kind: varchar("kind", {
      length: 20,
      enum: ["branch", "station", "office", "depot", "warehouse"],
    }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Ho_Chi_Minh"),
    status: varchar("status", { length: 20, enum: ["active", "inactive"] })
      .notNull()
      .default("active"),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("branch_org_id_unique").on(table.organizationId, table.id),
    unique("branch_org_code_unique").on(table.organizationId, table.code),
    foreignKey({
      name: "branch_parent_same_org_fk",
      columns: [table.organizationId, table.parentBranchId],
      foreignColumns: [table.organizationId, table.id],
    }),
    index("branch_org_status_idx").on(table.organizationId, table.status, table.kind),
  ],
);

export const locations = orgSchema.table(
  "location",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    branchId: uuid("branch_id"),
    publicCode: varchar("public_code", { length: 40 }).notNull(),
    kind: varchar("kind", {
      length: 24,
      enum: ["branch", "station", "office", "depot", "warehouse", "service_zone"],
    }).notNull(),
    displayName: varchar("display_name", { length: 180 }).notNull(),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    status: varchar("status", { length: 20, enum: ["active", "inactive"] })
      .notNull()
      .default("active"),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("location_org_id_unique").on(table.organizationId, table.id),
    unique("location_org_code_unique").on(table.organizationId, table.publicCode),
    foreignKey({
      name: "location_branch_same_org_fk",
      columns: [table.organizationId, table.branchId],
      foreignColumns: [branches.organizationId, branches.id],
    }),
  ],
);

export const principals = iamSchema.table(
  "principal",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    kind: varchar("kind", { length: 16, enum: ["human", "service"] }).notNull(),
    identityProvider: varchar("identity_provider", { length: 120 }).notNull(),
    subjectHmac: bytea("subject_hmac").notNull(),
    displayAlias: varchar("display_alias", { length: 100 }).notNull(),
    status: varchar("status", {
      length: 20,
      enum: ["invited", "active", "suspended", "revoked"],
    }).notNull().default("active"),
    lastAuthenticatedAt: timestamp("last_authenticated_at", { withTimezone: true }),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("principal_org_id_unique").on(table.organizationId, table.id),
    unique("principal_subject_unique").on(
      table.organizationId,
      table.identityProvider,
      table.subjectHmac,
    ),
  ],
);

export const vehicles = fleetSchema.table(
  "vehicle",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    homeBranchId: uuid("home_branch_id").notNull(),
    publicCode: varchar("public_code", { length: 40 }).notNull(),
    vehicleType: varchar("vehicle_type", {
      length: 32,
      enum: ["coach", "minibus", "cargo_light", "cargo_medium", "cargo_heavy"],
    }).notNull(),
    seatCapacity: integer("seat_capacity").notNull().default(0),
    cargoCapacityGrams: bigint("cargo_capacity_grams", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    operationalStatus: varchar("operational_status", {
      length: 24,
      enum: ["available", "assigned", "in_service", "maintenance", "blocked", "retired"],
    }).notNull().default("available"),
    blockedReasonCode: varchar("blocked_reason_code", { length: 50 }),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("vehicle_org_id_unique").on(table.organizationId, table.id),
    unique("vehicle_org_code_unique").on(table.organizationId, table.publicCode),
    foreignKey({
      name: "vehicle_home_branch_same_org_fk",
      columns: [table.organizationId, table.homeBranchId],
      foreignColumns: [branches.organizationId, branches.id],
    }),
    index("vehicle_branch_status_idx").on(
      table.organizationId,
      table.homeBranchId,
      table.operationalStatus,
    ),
  ],
);

export const drivers = workforceSchema.table(
  "driver",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    homeBranchId: uuid("home_branch_id").notNull(),
    publicCode: varchar("public_code", { length: 40 }).notNull(),
    displayAlias: varchar("display_alias", { length: 100 }).notNull(),
    operationalStatus: varchar("operational_status", {
      length: 28,
      enum: ["available", "working", "leave", "verification_pending", "blocked", "retired"],
    }).notNull().default("verification_pending"),
    blockedReasonCode: varchar("blocked_reason_code", { length: 50 }),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("driver_org_id_unique").on(table.organizationId, table.id),
    unique("driver_org_code_unique").on(table.organizationId, table.publicCode),
    foreignKey({
      name: "driver_home_branch_same_org_fk",
      columns: [table.organizationId, table.homeBranchId],
      foreignColumns: [branches.organizationId, branches.id],
    }),
    index("driver_branch_status_idx").on(
      table.organizationId,
      table.homeBranchId,
      table.operationalStatus,
    ),
  ],
);

export const cargoOrders = cargoSchema.table(
  "cargo_order",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    owningBranchId: uuid("owning_branch_id").notNull(),
    assignedBranchId: uuid("assigned_branch_id"),
    publicCode: varchar("public_code", { length: 48 }).notNull(),
    serviceLevel: varchar("service_level", {
      length: 24,
      enum: ["standard", "same_day", "express", "full_trip"],
    }).notNull(),
    status: varchar("status", {
      length: 24,
      enum: [
        "draft",
        "quoted",
        "confirmed",
        "received",
        "loaded",
        "in_transit",
        "arrived",
        "delivered",
        "reconciled",
        "exception",
        "cancelled",
      ],
    }).notNull().default("draft"),
    originLocationId: uuid("origin_location_id").notNull(),
    destinationLocationId: uuid("destination_location_id").notNull(),
    packageCount: integer("package_count").notNull(),
    totalWeightGrams: bigint("total_weight_grams", { mode: "bigint" }).notNull(),
    declaredValueMinor: bigint("declared_value_minor", { mode: "bigint" }),
    currency: char("currency", { length: 3 }).notNull().default("VND"),
    slaDueAt: timestamp("sla_due_at", { withTimezone: true }).notNull(),
    createdByPrincipalId: uuid("created_by_principal_id").notNull(),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("cargo_order_org_id_unique").on(table.organizationId, table.id),
    unique("cargo_order_org_code_unique").on(table.organizationId, table.publicCode),
    foreignKey({
      name: "cargo_order_owning_branch_same_org_fk",
      columns: [table.organizationId, table.owningBranchId],
      foreignColumns: [branches.organizationId, branches.id],
    }),
    foreignKey({
      name: "cargo_order_assigned_branch_same_org_fk",
      columns: [table.organizationId, table.assignedBranchId],
      foreignColumns: [branches.organizationId, branches.id],
    }),
    foreignKey({
      name: "cargo_order_origin_same_org_fk",
      columns: [table.organizationId, table.originLocationId],
      foreignColumns: [locations.organizationId, locations.id],
    }),
    foreignKey({
      name: "cargo_order_destination_same_org_fk",
      columns: [table.organizationId, table.destinationLocationId],
      foreignColumns: [locations.organizationId, locations.id],
    }),
    foreignKey({
      name: "cargo_order_creator_same_org_fk",
      columns: [table.organizationId, table.createdByPrincipalId],
      foreignColumns: [principals.organizationId, principals.id],
    }),
    index("cargo_order_branch_status_created_idx").on(
      table.organizationId,
      table.owningBranchId,
      table.status,
      table.createdAt,
      table.id,
    ),
    check("cargo_order_package_count_positive", sql`${table.packageCount} > 0`),
    check(
      "cargo_order_weight_bounded",
      sql`${table.totalWeightGrams} > 0 AND ${table.totalWeightGrams} <= 100000000`,
    ),
  ],
);

export const cargoPackages = cargoSchema.table(
  "cargo_package",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    cargoOrderId: uuid("cargo_order_id").notNull(),
    publicCode: varchar("public_code", { length: 64 }).notNull(),
    categoryCode: varchar("category_code", { length: 50 }).notNull(),
    quantity: integer("quantity").notNull(),
    unitWeightGrams: bigint("unit_weight_grams", { mode: "bigint" }).notNull(),
    lengthMm: integer("length_mm"),
    widthMm: integer("width_mm"),
    heightMm: integer("height_mm"),
    fragile: boolean("fragile").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("cargo_package_org_id_unique").on(table.organizationId, table.id),
    unique("cargo_package_order_code_unique").on(
      table.organizationId,
      table.cargoOrderId,
      table.publicCode,
    ),
    foreignKey({
      name: "cargo_package_order_same_org_fk",
      columns: [table.organizationId, table.cargoOrderId],
      foreignColumns: [cargoOrders.organizationId, cargoOrders.id],
    }),
  ],
);

export const cargoOrderContacts = cargoPrivateSchema.table(
  "order_contact",
  {
    cargoOrderId: uuid("cargo_order_id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    senderContactCiphertext: bytea("sender_contact_ciphertext").notNull(),
    senderPhoneLookupHmac: bytea("sender_phone_lookup_hmac"),
    receiverContactCiphertext: bytea("receiver_contact_ciphertext").notNull(),
    receiverPhoneLookupHmac: bytea("receiver_phone_lookup_hmac"),
    originAddressCiphertext: bytea("origin_address_ciphertext"),
    destinationAddressCiphertext: bytea("destination_address_ciphertext"),
    keyVersion: smallint("key_version").notNull(),
    retentionUntil: date("retention_until").notNull(),
    ...mutableTimestamps(),
  },
  (table) => [
    unique("order_contact_org_order_unique").on(table.organizationId, table.cargoOrderId),
    foreignKey({
      name: "order_contact_order_same_org_fk",
      columns: [table.organizationId, table.cargoOrderId],
      foreignColumns: [cargoOrders.organizationId, cargoOrders.id],
    }),
  ],
);

export const cargoOrderEvents = cargoSchema.table(
  "cargo_order_event",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    cargoOrderId: uuid("cargo_order_id").notNull(),
    aggregateVersion: bigint("aggregate_version", { mode: "number" }).notNull(),
    fromStatus: varchar("from_status", { length: 24 }),
    toStatus: varchar("to_status", { length: 24 }).notNull(),
    reasonCode: varchar("reason_code", { length: 60 }).notNull(),
    actorPrincipalId: uuid("actor_principal_id").notNull(),
    occurredAt: eventTimestamp(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    safeMetadata: jsonb("safe_metadata").$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    unique("cargo_order_event_org_id_unique").on(table.organizationId, table.id),
    unique("cargo_order_event_version_unique").on(
      table.organizationId,
      table.cargoOrderId,
      table.aggregateVersion,
    ),
    foreignKey({
      name: "cargo_order_event_order_same_org_fk",
      columns: [table.organizationId, table.cargoOrderId],
      foreignColumns: [cargoOrders.organizationId, cargoOrders.id],
    }),
    foreignKey({
      name: "cargo_order_event_actor_same_org_fk",
      columns: [table.organizationId, table.actorPrincipalId],
      foreignColumns: [principals.organizationId, principals.id],
    }),
  ],
);

export const auditEvents = auditSchema.table(
  "audit_event",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    occurredAt: eventTimestamp(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    actorPrincipalId: uuid("actor_principal_id").notNull(),
    action: varchar("action", { length: 120 }).notNull(),
    resourceType: varchar("resource_type", { length: 60 }).notNull(),
    resourceId: uuid("resource_id").notNull(),
    outcome: varchar("outcome", {
      length: 16,
      enum: ["success", "denied", "failure"],
    }).notNull(),
    requestId: varchar("request_id", { length: 64 }).notNull(),
    reasonCode: varchar("reason_code", { length: 80 }),
    redactedChanges: jsonb("redacted_changes").$type<readonly Record<string, unknown>[]>().notNull().default([]),
    sourceIpHmac: bytea("source_ip_hmac"),
    contentHash: bytea("content_hash").notNull(),
  },
  (table) => [
    unique("audit_event_org_id_unique").on(table.organizationId, table.id),
    foreignKey({
      name: "audit_event_actor_same_org_fk",
      columns: [table.organizationId, table.actorPrincipalId],
      foreignColumns: [principals.organizationId, principals.id],
    }),
    index("audit_event_time_idx").on(table.organizationId, table.occurredAt, table.id),
  ],
);

export const idempotencyKeys = platformSchema.table(
  "idempotency_key",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    principalId: uuid("principal_id").notNull(),
    operation: varchar("operation", { length: 120 }).notNull(),
    keyHmac: bytea("key_hmac").notNull(),
    requestHash: bytea("request_hash").notNull(),
    state: varchar("state", {
      length: 16,
      enum: ["pending", "completed", "failed"],
    }).notNull().default("pending"),
    httpStatus: smallint("http_status"),
    safeResponse: jsonb("safe_response").$type<Record<string, unknown>>(),
    resourceType: varchar("resource_type", { length: 60 }),
    resourceId: uuid("resource_id"),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("idempotency_org_id_unique").on(table.organizationId, table.id),
    unique("idempotency_request_unique").on(
      table.organizationId,
      table.principalId,
      table.operation,
      table.keyHmac,
    ),
    foreignKey({
      name: "idempotency_principal_same_org_fk",
      columns: [table.organizationId, table.principalId],
      foreignColumns: [principals.organizationId, principals.id],
    }),
    index("idempotency_expiry_idx").on(table.expiresAt),
  ],
);

export const outboxMessages = platformSchema.table(
  "outbox_message",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    aggregateType: varchar("aggregate_type", { length: 60 }).notNull(),
    aggregateId: uuid("aggregate_id").notNull(),
    aggregateVersion: bigint("aggregate_version", { mode: "number" }).notNull(),
    eventType: varchar("event_type", { length: 120 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    occurredAt: eventTimestamp(),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    attemptCount: integer("attempt_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    lastErrorCode: varchar("last_error_code", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("outbox_org_id_unique").on(table.organizationId, table.id),
    unique("outbox_aggregate_event_unique").on(
      table.organizationId,
      table.aggregateType,
      table.aggregateId,
      table.aggregateVersion,
      table.eventType,
    ),
    index("outbox_aggregate_idx").on(
      table.organizationId,
      table.aggregateType,
      table.aggregateId,
      table.aggregateVersion,
    ),
  ],
);

export const legacyWorkspaceStates = platformSchema.table("legacy_workspace_state", {
  stateKey: varchar("state_key", { length: 80 }).primaryKey(),
  payload: jsonb("payload").$type<unknown>().notNull(),
  version: bigint("version", { mode: "number" }).notNull().default(1),
  ...mutableTimestamps(),
});

export const relationalOrganizations = pgTable("organizations", {
  id: varchar("id", { length: 24 }).primaryKey(),
  code: varchar("code", { length: 32 }).notNull(),
  legalName: varchar("legal_name", { length: 180 }).notNull(),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Ho_Chi_Minh"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  ...mutableTimestamps(),
});

export const relationalVehicles = pgTable("vehicles", {
  id: varchar("id", { length: 20 }).primaryKey(),
  organizationId: varchar("organization_id", { length: 24 }).notNull().references(() => relationalOrganizations.id),
  name: varchar("name", { length: 120 }).notNull(),
  vehicleType: varchar("vehicle_type", { length: 32 }).notNull(),
  operationalStatus: varchar("operational_status", { length: 24 }).notNull(),
  odometerKm: integer("odometer_km").notNull(),
  readinessPercent: integer("readiness_percent").notNull(),
  ...mutableTimestamps(),
});

export const relationalDrivers = pgTable("drivers", {
  id: varchar("id", { length: 24 }).primaryKey(),
  organizationId: varchar("organization_id", { length: 24 }).notNull().references(() => relationalOrganizations.id),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  availability: varchar("availability", { length: 28 }).notNull(),
  shift: varchar("shift", { length: 20 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  email: varchar("email", { length: 254 }),
  birthDate: date("birth_date"),
  address: varchar("address", { length: 300 }),
  licenseNumber: varchar("license_number", { length: 32 }),
  licenseExpiry: date("license_expiry").notNull(),
  vehicleId: varchar("vehicle_id", { length: 20 }).references(() => relationalVehicles.id),
  ...mutableTimestamps(),
});

export const transportOrders = pgTable("transport_orders", {
  id: varchar("id", { length: 32 }).primaryKey(),
  organizationId: varchar("organization_id", { length: 24 }).notNull().references(() => relationalOrganizations.id),
  customerName: varchar("customer_name", { length: 180 }).notNull(),
  serviceType: varchar("service_type", { length: 40 }).notNull(),
  cargoType: varchar("cargo_type", { length: 50 }).notNull(),
  status: varchar("status", { length: 28 }).notNull(),
  packageCount: integer("package_count").notNull(),
  weightKg: numeric("weight_kg", { precision: 12, scale: 2 }).notNull(),
  slaDeadline: timestamp("sla_deadline", { withTimezone: true }).notNull(),
  contact: jsonb("contact").$type<{ name: string; phone: string; email?: string }>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const relationalDispatchTasks = pgTable("dispatch_tasks", {
  id: varchar("id", { length: 32 }).primaryKey(),
  organizationId: varchar("organization_id", { length: 24 }).notNull().references(() => relationalOrganizations.id),
  serviceDate: date("service_date").notNull(),
  routeCode: varchar("route_code", { length: 48 }).notNull(),
  vehicleId: varchar("vehicle_id", { length: 20 }).references(() => relationalVehicles.id),
  driverId: varchar("driver_id", { length: 24 }).references(() => relationalDrivers.id),
  status: varchar("status", { length: 24 }).notNull(),
  ...mutableTimestamps(),
});

export const relationalTicketRoutes = pgTable("ticket_routes", {
  id: varchar("id", { length: 24 }).primaryKey(),
  origin: varchar("origin", { length: 180 }).notNull(),
  destination: varchar("destination", { length: 180 }).notNull(),
  durationLabel: varchar("duration_label", { length: 40 }).notNull(),
  status: varchar("status", { length: 16 }).notNull().default("active"),
  ...mutableTimestamps(),
});

export const relationalTicketTrips = pgTable("ticket_trips", {
  id: varchar("id", { length: 24 }).primaryKey(),
  routeId: varchar("route_id", { length: 24 }).notNull().references(() => relationalTicketRoutes.id),
  serviceDate: date("service_date").notNull(),
  departureTime: time("departure_time").notNull(),
  arrivalTime: time("arrival_time").notNull(),
  vehicleDisplay: varchar("vehicle_display", { length: 100 }).notNull(),
  serviceClass: varchar("service_class", { length: 40 }).notNull(),
  pickupPoint: varchar("pickup_point", { length: 180 }).notNull(),
  dropoffPoint: varchar("dropoff_point", { length: 180 }).notNull(),
  seatCapacity: integer("seat_capacity").notNull(),
  seatLayout: varchar("seat_layout", { length: 16 }).notNull().default("seated"),
  ticketPrice: bigint("ticket_price", { mode: "number" }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("scheduled"),
  crewShiftId: varchar("crew_shift_id", { length: 32 }).references(() => driverShifts.id),
  crewVehicleId: varchar("crew_vehicle_id", { length: 20 }).references(() => relationalVehicles.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  changedAt: timestamp("changed_at", { withTimezone: true }),
  salesSuspendedAt: timestamp("sales_suspended_at", { withTimezone: true }),
  changeNote: varchar("change_note", { length: 500 }),
  ...mutableTimestamps(),
}, (table) => [
  uniqueIndex("ticket_trips_published_schedule_idx").on(table.routeId, table.serviceDate, table.departureTime)
    .where(sql`${table.publishedAt} IS NOT NULL AND ${table.status} <> 'cancelled'`),
  check("ticket_trips_crew_pair", sql`(${table.crewShiftId} IS NULL) = (${table.crewVehicleId} IS NULL)`),
]);

export const appUserProfiles = pgTable("app_user_profiles", {
  authUserId: uuid("auth_user_id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  displayName: varchar("display_name", { length: 160 }).notNull(),
  preferredName: varchar("preferred_name", { length: 100 }),
  phone: varchar("phone", { length: 32 }),
  gender: varchar("gender", { length: 16 }),
  birthDate: date("birth_date"),
  address: varchar("address", { length: 300 }),
  addressPoint: jsonb("address_point").$type<{ lat: number; lng: number }>(),
  checkoutProfileConfirmed: boolean("checkout_profile_confirmed").notNull().default(false),
  occupation: varchar("occupation", { length: 100 }),
  avatarWebp: bytea("avatar_webp"),
  role: varchar("role", { length: 16 }).notNull().default("customer"),
  identityProvider: varchar("identity_provider", { length: 24 }).notNull().default("google"),
  ...mutableTimestamps(),
});

export const staffRoleChanges = pgTable("staff_role_changes", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  actorId: uuid("actor_id").notNull(),
  targetId: uuid("target_id").notNull(),
  oldRole: varchar("old_role", { length: 16 }).notNull(),
  newRole: varchar("new_role", { length: 16 }).notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const driverShifts = pgTable("driver_shifts", {
  id: varchar("id", { length: 32 }).primaryKey(),
  driverId: varchar("driver_id", { length: 24 }).notNull().references(() => relationalDrivers.id),
  shift: varchar("shift", { length: 20 }).notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  location: varchar("location", { length: 160 }).notNull(),
  duties: varchar("duties", { length: 250 }).notNull(),
  note: varchar("note", { length: 500 }).notNull().default(""),
  attendance: varchar("attendance", { length: 16 }).notNull().default("pending"),
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  checkedOutAt: timestamp("checked_out_at", { withTimezone: true }),
  attendanceNote: varchar("attendance_note", { length: 500 }).notNull().default(""),
  attendanceBy: uuid("attendance_by").references(() => appUserProfiles.authUserId),
  attendanceUpdatedAt: timestamp("attendance_updated_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const relationalCustomers = pgTable("customers", {
  id: varchar("id", { length: 24 }).primaryKey(),
  organizationId: varchar("organization_id", { length: 24 }).notNull().references(() => relationalOrganizations.id),
  authUserId: uuid("auth_user_id").references(() => appUserProfiles.authUserId, { onDelete: "set null" }),
  displayName: varchar("display_name", { length: 180 }).notNull(),
  contactEmail: varchar("contact_email", { length: 254 }).notNull().default(""),
  contactPhone: varchar("contact_phone", { length: 32 }).notNull().default(""),
  contactAddress: varchar("contact_address", { length: 300 }).notNull().default(""),
  ...mutableTimestamps(),
});

export const customerPhoneNumbers = pgTable("customer_phone_numbers", {
  phone: varchar("phone", { length: 32 }).primaryKey(),
  customerId: varchar("customer_id", { length: 24 }).notNull().references(() => relationalCustomers.id, { onDelete: "cascade" }),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passengerBookingOrders = pgTable("passenger_booking_orders", {
  id: varchar("id", { length: 32 }).primaryKey(),
  authUserId: uuid("auth_user_id").references(() => appUserProfiles.authUserId),
  customerName: varchar("customer_name", { length: 100 }).notNull(),
  customerPhone: varchar("customer_phone", { length: 32 }).notNull(),
  customerEmail: varchar("customer_email", { length: 320 }).notNull(),
  status: varchar("status", { length: 24 }).notNull().default("Chờ thanh toán"),
  paymentMethod: varchar("payment_method", { length: 24 }).notNull().default("Chưa chọn"),
  totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
  automaticSlot: varchar("automatic_slot", { length: 16 }),
  holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
  holdExpiredAt: timestamp("hold_expired_at", { withTimezone: true }),
  ...mutableTimestamps(),
}, (table) => [
  check("passenger_orders_owner_or_scheduler", sql`
    (${table.authUserId} IS NOT NULL AND ${table.automaticSlot} IS NULL
      AND ${table.holdExpiresAt} IS NULL AND ${table.holdExpiredAt} IS NULL)
    OR (${table.authUserId} IS NULL AND ${table.automaticSlot} IS NOT NULL AND ${table.holdExpiresAt} IS NOT NULL
      AND (${table.holdExpiredAt} IS NULL OR ${table.holdExpiredAt} >= ${table.holdExpiresAt}))
  `),
  uniqueIndex("passenger_orders_automatic_slot_idx").on(table.automaticSlot).where(sql`${table.automaticSlot} IS NOT NULL`),
  index("passenger_orders_expiring_hold_idx").on(table.holdExpiresAt)
    .where(sql`${table.automaticSlot} IS NOT NULL AND ${table.status} = 'Chờ thanh toán'`),
]);

export const customerSupportRequests = pgTable("customer_support_requests", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  authUserId: uuid("auth_user_id").references(() => appUserProfiles.authUserId),
  contactMode: varchar("contact_mode", { length: 12 }).notNull().default("account"),
  topic: varchar("topic", { length: 16 }).notNull().default("other"),
  contactName: varchar("contact_name", { length: 100 }),
  contactEmail: varchar("contact_email", { length: 254 }),
  contactPhone: varchar("contact_phone", { length: 32 }),
  orderReference: varchar("order_reference", { length: 32 }),
  travelDate: date("travel_date"),
  subject: varchar("subject", { length: 120 }).notNull(),
  message: varchar("message", { length: 2000 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedBy: uuid("resolved_by").references(() => appUserProfiles.authUserId),
  trackingDigest: char("tracking_digest", { length: 64 }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  reply: varchar("reply", { length: 2000 }),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("customer_support_tracking_digest_idx").on(table.trackingDigest).where(sql`${table.trackingDigest} IS NOT NULL`),
]);

export const passengerBookingOrderItems = pgTable("passenger_booking_order_items", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: varchar("order_id", { length: 32 }).notNull().references(() => passengerBookingOrders.id, { onDelete: "cascade" }),
  tripId: varchar("trip_id", { length: 24 }).notNull().references(() => relationalTicketTrips.id),
  routeLabel: varchar("route_label", { length: 360 }).notNull(),
  serviceDate: date("service_date").notNull(),
  departureTime: time("departure_time").notNull(),
  seatCodes: varchar("seat_codes", { length: 8 }).array().notNull(),
  unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
  lineTotal: bigint("line_total", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const relationalTicketBookings = pgTable("ticket_bookings", {
  id: varchar("id", { length: 32 }).primaryKey(),
  tripId: varchar("trip_id", { length: 24 }).notNull().references(() => relationalTicketTrips.id),
  routeLabel: varchar("route_label", { length: 360 }).notNull(),
  serviceDate: date("service_date").notNull(),
  departureTime: time("departure_time").notNull(),
  totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
  status: varchar("status", { length: 24 }).notNull(),
  customerName: varchar("customer_name", { length: 100 }).notNull().default("Khách tại quầy"),
  customerPhone: varchar("customer_phone", { length: 32 }).notNull().default("Chưa cập nhật"),
  customerEmail: varchar("customer_email", { length: 320 }).notNull().default(""),
  bookingChannel: varchar("booking_channel", { length: 24 }).notNull().default("Tại quầy"),
  paymentStatus: varchar("payment_status", { length: 24 }).notNull().default("Chưa thanh toán"),
  paymentMethod: varchar("payment_method", { length: 24 }).notNull().default("Chưa chọn"),
  customerAuthUserId: uuid("customer_auth_user_id").references(() => appUserProfiles.authUserId),
  customerOrderId: varchar("customer_order_id", { length: 32 }).references(() => passengerBookingOrders.id),
  customerProfileId: varchar("customer_profile_id", { length: 24 }).references(() => relationalCustomers.id, { onDelete: "set null" }),
  transferAddress: varchar("transfer_address", { length: 300 }),
  transferFee: integer("transfer_fee").notNull().default(0),
  transferPoint: jsonb("transfer_point").$type<{ lat: number; lng: number }>(),
  parcelQuantity: integer("parcel_quantity").notNull().default(0),
  parcelNote: varchar("parcel_note", { length: 500 }).notNull().default(""),
  refundStatus: text("refund_status"),
  refundAmount: bigint("refund_amount", { mode: "number" }),
  refundReference: varchar("refund_reference", { length: 100 }),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
  refundedBy: uuid("refunded_by").references(() => appUserProfiles.authUserId),
  ...mutableTimestamps(),
});

export const relationalContractRequests = pgTable("contract_requests", {
  id: varchar("id", { length: 32 }).primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  status: varchar("status", { length: 28 }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  estimatedValue: bigint("estimated_value", { mode: "number" }).notNull(),
  recordSource: varchar("record_source", { length: 16 }).notNull(),
  contact: jsonb("contact").$type<{ name: string; phone: string; email?: string }>(),
  ...mutableTimestamps(),
});

export const relationalMaintenanceOrders = pgTable("maintenance_orders", {
  id: varchar("id", { length: 32 }).primaryKey(),
  vehicleId: varchar("vehicle_id", { length: 20 }).notNull().references(() => relationalVehicles.id),
  jobName: varchar("job_name", { length: 180 }).notNull(),
  status: varchar("status", { length: 28 }).notNull(),
  priority: varchar("priority", { length: 20 }).notNull(),
  dueDate: date("due_date").notNull(),
  ...mutableTimestamps(),
});

export const relationalInvoices = pgTable("invoices", {
  id: varchar("id", { length: 32 }).primaryKey(),
  customerName: varchar("customer_name", { length: 180 }).notNull(),
  referenceCode: varchar("reference_code", { length: 40 }).notNull(),
  amount: bigint("amount", { mode: "number" }).notNull(),
  dueDate: date("due_date").notNull(),
  originalStatus: varchar("original_status", { length: 24 }).notNull(),
  manuallyPaid: boolean("manually_paid").notNull().default(false),
  ...mutableTimestamps(),
});

export const workItems = pgTable(
  "work_items",
  {
    id: varchar("id", { length: 32 }).primaryKey(),
    organizationId: varchar("organization_id", { length: 24 })
      .notNull()
      .references(() => relationalOrganizations.id),
    module: varchar("module", {
      length: 24,
      enum: ["cargo", "dispatch", "passenger", "contract", "maintenance", "billing", "reporting", "audit"],
    }).notNull(),
    workKind: varchar("work_kind", {
      length: 16,
      enum: ["standard", "approval", "audit"],
    }).notNull().default("standard"),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    resourceType: varchar("resource_type", { length: 40 }).notNull(),
    resourceId: varchar("resource_id", { length: 64 }),
    routePath: varchar("route_path", { length: 180 }).notNull(),
    priority: varchar("priority", {
      length: 12,
      enum: ["low", "normal", "high", "urgent"],
    }).notNull().default("normal"),
    status: varchar("status", {
      length: 24,
      enum: [
        "new", "claimed", "in_progress", "waiting_approval",
        "waiting_evidence", "completed", "rejected",
      ],
    }).notNull().default("new"),
    assignedRole: varchar("assigned_role", {
      length: 32,
      enum: [
        "dispatcher", "cargo-agent", "ticket-agent", "contract-sales",
        "maintenance-technician", "finance-officer", "operations-manager", "auditor",
      ],
    }).notNull(),
    originRole: varchar("origin_role", {
      length: 32,
      enum: [
        "dispatcher", "cargo-agent", "ticket-agent", "contract-sales",
        "maintenance-technician", "finance-officer", "operations-manager", "auditor",
      ],
    }).notNull(),
    assignedTo: varchar("assigned_to", { length: 120 }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    ...mutableTimestamps(),
  },
  (table) => [
    index("work_items_role_queue_idx").on(
      table.organizationId,
      table.assignedRole,
      table.status,
      table.dueAt,
    ),
    index("work_items_module_status_idx").on(
      table.organizationId,
      table.module,
      table.status,
      table.updatedAt,
    ),
    index("work_items_resource_idx")
      .on(table.resourceType, table.resourceId)
      .where(sql`${table.resourceId} IS NOT NULL`),
    check("work_items_version_positive", sql`${table.version} > 0`),
  ],
);

export const workItemComments = pgTable(
  "work_item_comments",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    workItemId: varchar("work_item_id", { length: 32 })
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    authorRole: varchar("author_role", {
      length: 32,
      enum: [
        "dispatcher", "cargo-agent", "ticket-agent", "contract-sales",
        "maintenance-technician", "finance-officer", "operations-manager", "auditor",
      ],
    }).notNull(),
    authorLabel: varchar("author_label", { length: 120 }).notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("work_item_comments_timeline_idx").on(table.workItemId, table.createdAt, table.id),
  ],
);

export const workItemEvents = pgTable(
  "work_item_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    workItemId: varchar("work_item_id", { length: 32 })
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    action: varchar("action", { length: 48 }).notNull(),
    fromStatus: varchar("from_status", {
      length: 24,
      enum: [
        "new", "claimed", "in_progress", "waiting_approval",
        "waiting_evidence", "completed", "rejected",
      ],
    }),
    toStatus: varchar("to_status", {
      length: 24,
      enum: [
        "new", "claimed", "in_progress", "waiting_approval",
        "waiting_evidence", "completed", "rejected",
      ],
    }),
    actorRole: varchar("actor_role", {
      length: 32,
      enum: [
        "dispatcher", "cargo-agent", "ticket-agent", "contract-sales",
        "maintenance-technician", "finance-officer", "operations-manager", "auditor",
      ],
    }).notNull(),
    actorLabel: varchar("actor_label", { length: 120 }).notNull(),
    note: text("note").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("work_item_events_timeline_idx").on(table.workItemId, table.occurredAt, table.id),
    uniqueIndex("work_item_events_seed_guard_idx").on(
      table.workItemId,
      table.action,
      table.occurredAt,
    ),
  ],
);

export const roleNotifications = pgTable(
  "role_notifications",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    recipientRole: varchar("recipient_role", {
      length: 32,
      enum: [
        "dispatcher", "cargo-agent", "ticket-agent", "contract-sales",
        "maintenance-technician", "finance-officer", "operations-manager", "auditor",
      ],
    }).notNull(),
    workItemId: varchar("work_item_id", { length: 32 })
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    message: varchar("message", { length: 1000 }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("role_notifications_inbox_idx").on(table.recipientRole, table.createdAt, table.id),
    index("role_notifications_unread_idx")
      .on(table.recipientRole, table.createdAt)
      .where(sql`${table.readAt} IS NULL`),
    uniqueIndex("role_notifications_seed_guard_idx").on(
      table.workItemId,
      table.recipientRole,
      table.title,
      table.createdAt,
    ),
  ],
);

export type CargoOrderRow = typeof cargoOrders.$inferSelect;
export type NewCargoOrderRow = typeof cargoOrders.$inferInsert;
export type CargoPackageRow = typeof cargoPackages.$inferSelect;
export type NewCargoPackageRow = typeof cargoPackages.$inferInsert;
export type CargoOrderEventRow = typeof cargoOrderEvents.$inferSelect;
export type WorkItemRow = typeof workItems.$inferSelect;
export type NewWorkItemRow = typeof workItems.$inferInsert;
export type WorkItemCommentRow = typeof workItemComments.$inferSelect;
export type WorkItemEventRow = typeof workItemEvents.$inferSelect;
export type RoleNotificationRow = typeof roleNotifications.$inferSelect;
