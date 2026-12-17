import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PORTAL_ROUTES } from "../lib/access-control.ts";
import { WORKSPACE_STATE_KEYS } from "../lib/workspace-state.ts";
import {
  STAFF_ROLES, bookingCommandPermission, bookingForStaff, canOpenPortal, isStaffRole,
  staffCan, storedAppRole, workspaceRead, workspaceWrite,
} from "../lib/staff-access.ts";

const routes = (role) => PORTAL_ROUTES.filter(({ path }) => canOpenPortal(role, path)).map(({ path }) => path);
const allowed = (permission) => STAFF_ROLES.filter((role) => staffCan(role, permission));

test("only the general manager sees every module and administers staff", () => {
  assert.equal(routes("manager").length, PORTAL_ROUTES.length);
  assert.deepEqual(allowed("staff:manage"), ["manager"]);
  assert.deepEqual(allowed("news:manage"), ["manager"]);
  assert.deepEqual(routes("ticket_agent"), ["/quan-tri", "/don-hang", "/ve-xe", "/hop-dong", "/khach-hang", "/quan-tri/ho-tro"]);
  assert.deepEqual(routes("dispatcher"), ["/quan-tri", "/dieu-phoi", "/doi-xe", "/tai-xe", "/ve-xe", "/bao-duong"]);
  assert.deepEqual(routes("accountant"), ["/quan-tri", "/ve-xe", "/tai-chinh", "/bao-cao"]);
});

test("customers, unknown profiles and client role objects cannot enter the portal", () => {
  for (const input of [null, undefined, "customer", "Manager", "sales", "__proto__", { role: "manager" }]) {
    assert.equal(isStaffRole(input), false);
    assert.equal(storedAppRole(input), "customer");
    assert.deepEqual(routes(input), []);
  }
  for (const role of STAFF_ROLES) assert.equal(storedAppRole(role), role);
  assert.equal(storedAppRole("admin"), "manager");
});

test("customer service collects payments and cancels bookings, finance confirms refunds, dispatch boards", () => {
  for (const action of ["record-payment", "edit-customer", "cancel"]) {
    assert.deepEqual(allowed(bookingCommandPermission[action]), ["manager", "ticket_agent"]);
  }
  assert.deepEqual(allowed(bookingCommandPermission["record-refund"]), ["manager", "accountant"]);
  for (const permission of ["boarding:scan", "timetable:manage", "driver:manage"]) {
    assert.deepEqual(allowed(permission), ["manager", "dispatcher"]);
  }
  assert.deepEqual(allowed("report:export"), ["manager", "accountant"]);
  assert.deepEqual(allowed("support:reply"), ["manager", "ticket_agent"]);
});

test("workspace keys do not bypass module permissions", () => {
  assert.deepEqual(Object.keys(workspaceRead).sort(), [...WORKSPACE_STATE_KEYS].sort());
  for (const permission of Object.values(workspaceRead)) {
    assert.equal(staffCan("customer", permission), false);
    assert.equal(staffCan("manager", permission), true);
  }
  assert.deepEqual(allowed(workspaceRead.bookings), ["manager", "ticket_agent"]);
  assert.deepEqual(allowed(workspaceWrite.dispatch), ["manager", "dispatcher"]);
  assert.deepEqual(allowed(workspaceWrite["maintenance-checklists"]), ["manager", "dispatcher"]);
  assert.deepEqual(allowed(workspaceWrite["paid-invoices"]), ["manager", "accountant"]);
  assert.equal(workspaceWrite.orders, undefined);
  assert.equal(workspaceWrite.contracts, undefined);
});

test("booking responses separate dispatch contacts from financial references", () => {
  const ticket = { id: "T", customerContact: { address: "home", phone: "mobile" }, customerEmail: "email",
    transferAddress: "pickup", transferPoint: {}, parcelNote: "note", providerTransaction: "payment", refundReference: "refund" };
  for (const role of ["manager", "ticket_agent"]) assert.deepEqual(bookingForStaff(role, ticket), ticket);
  const finance = bookingForStaff("accountant", ticket);
  const dispatch = bookingForStaff("dispatcher", ticket);
  assert.equal(finance.refundReference, "refund");
  assert.equal(finance.customerPhone, "");
  assert.equal(dispatch.customerPhone, "mobile");
  assert.equal(dispatch.transferAddress, "pickup");
  for (const key of ["transferAddress", "transferPoint", "parcelNote"]) assert.equal(key in finance, false);
  for (const key of ["providerTransaction", "refundReference"]) assert.equal(key in dispatch, false);
  for (const key of ["customerContact", "customerEmail"]) {
    assert.equal(key in finance, false);
    assert.equal(key in dispatch, false);
  }
  assert.throws(() => bookingForStaff("customer", ticket));
});

test("permission changes are manager-only, exclude Google and self, and audit atomically", async () => {
  const source = await readFile("lib/server/db/staff-roles.ts", "utf8");
  assert.equal(source.match(/await requireManager\("staff:manage"\)/g)?.length, 2);
  assert.match(source, /a.role = 'manager'/);
  assert.match(source, /t.identity_provider = 'email'/);
  assert.match(source, /a.auth_user_id <> t.auth_user_id/);
  assert.match(source, /FOR UPDATE[\s\S]*UPDATE public.app_user_profiles[\s\S]*INSERT INTO public.staff_role_changes/);
});
