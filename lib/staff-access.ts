import type { DemoBooking } from "../app/ve-xe/_lib/ticket-data.ts";
import { PERMISSIONS, portalRouteFor, type Permission, type PortalPath } from "./access-control.ts";
import type { WorkspaceStateKey } from "./workspace-state.ts";

export const STAFF_ROLES = ["manager", "ticket_agent", "dispatcher", "accountant", "driver"] as const;
export type StaffRole = typeof STAFF_ROLES[number];
export type AppUserRole = "customer" | StaffRole;

export const roleLabels: Record<AppUserRole, string> = {
  manager: "Quản lý tổng",
  ticket_agent: "Bán vé và CSKH",
  dispatcher: "Điều hành",
  accountant: "Kế toán",
  driver: "Tài xế",
  customer: "Không có quyền nội bộ",
};

const staffActions = [
  "vehicle:manage", "trip:operate", "trip:scan", "cash:operate", "staff:manage", "news:manage", "timetable:manage", "boarding:scan", "booking:collect",
  "booking:refund", "customer:manage", "driver:manage", "support:reply",
] as const;
export type StaffPermission = Permission | typeof staffActions[number];

const grants: Record<StaffRole, readonly StaffPermission[]> = {
  manager: [...PERMISSIONS, ...staffActions],
  driver: ["dashboard:read", "trip:operate", "trip:scan"],
  ticket_agent: [
    "cash:operate",
    "dashboard:read", "booking:read", "booking:create", "booking:cancel", "booking:collect",
    "customer:read", "customer:manage", "support:reply",
    "cargo-order:read", "cargo-order:create", "cargo-order:transition", "cargo-order:resolve-exception",
    "contract:read", "contract:create", "contract:transition",
  ],
  dispatcher: [
    "vehicle:manage", "trip:operate", "trip:scan",
    "dashboard:read", "booking:read", "boarding:scan", "timetable:manage",
    "dispatch:read", "dispatch:assign", "dispatch:auto-assign", "vehicle:read",
    "driver:read", "driver:manage", "maintenance:read", "maintenance:update-checklist",
  ],
  accountant: [
    "cash:operate",
    "dashboard:read", "booking:read", "booking:refund", "invoice:read", "invoice:record-payment",
    "report:read", "report:export",
  ],
};

export function isStaffRole(value: unknown): value is StaffRole {
  return STAFF_ROLES.some((role) => role === value);
}

export function storedAppRole(value: unknown): AppUserRole {
  if (value === "admin") return "manager"; // Legacy profiles before migration 0010.
  return isStaffRole(value) ? value : "customer";
}

export function staffCan(role: AppUserRole, permission: StaffPermission) {
  return isStaffRole(role) && grants[role].includes(permission);
}

export function canOpenPortal(role: AppUserRole, path: PortalPath) {
  return staffCan(role, portalRouteFor(path).viewPermission);
}

export const bookingCommandPermission = {
  "edit-customer": "booking:create",
  cancel: "booking:cancel",
  "record-payment": "booking:collect",
  "record-refund": "booking:refund",
} as const satisfies Record<string, StaffPermission>;

export const workspaceRead: Record<WorkspaceStateKey, StaffPermission> = {
  orders: "cargo-order:read", dispatch: "dispatch:read", fleet: "vehicle:read", drivers: "driver:read",
  // The legacy raw booking dataset includes CRM contacts. The ticket API projects by role.
  "ticket-catalog": "booking:read", bookings: "customer:read", "contract-catalog": "contract:read",
  contracts: "contract:read", customers: "customer:read", maintenance: "maintenance:read",
  "maintenance-checklists": "maintenance:read", finance: "invoice:read", "paid-invoices": "invoice:read",
  reports: "report:read",
};

// Bulk replacement of orders/contracts stays with the manager. Sales uses the validated record API.
export const workspaceWrite: Partial<Record<WorkspaceStateKey, StaffPermission>> = {
  dispatch: "dispatch:assign", "maintenance-checklists": "maintenance:update-checklist",
  "paid-invoices": "invoice:record-payment",
};

export function bookingForStaff(role: AppUserRole, booking: DemoBooking): DemoBooking {
  if (!staffCan(role, "booking:read")) throw new Error("Booking access denied");
  if (staffCan(role, "customer:read")) return booking;
  const dispatch = staffCan(role, "boarding:scan");
  const finance = staffCan(role, "booking:refund");
  return {
    id: booking.id, source: booking.source, tripId: booking.tripId, routeLabel: booking.routeLabel,
    date: booking.date, departure: booking.departure, seats: booking.seats, total: booking.total,
    status: booking.status, createdAt: booking.createdAt, customerName: booking.customerName,
    bookingChannel: booking.bookingChannel, customerOrderId: booking.customerOrderId,
    holdExpired: booking.holdExpired, paymentStatus: booking.paymentStatus, paymentMethod: booking.paymentMethod,
    onlineStatus: booking.onlineStatus, paymentProvider: booking.paymentProvider, refundStatus: booking.refundStatus,
    transferFee: booking.transferFee, customerPhone: dispatch ? booking.customerContact?.phone || booking.customerPhone : "",
    ...(dispatch && {
      transferAddress: booking.transferAddress, transferPoint: booking.transferPoint,
      parcelQuantity: booking.parcelQuantity, parcelNote: booking.parcelNote,
    }),
    ...(finance && {
      refundAmount: booking.refundAmount, refundReference: booking.refundReference, refundedAt: booking.refundedAt,
      providerTransaction: booking.providerTransaction,
    }),
  };
}
