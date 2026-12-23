import { scopeStaff, getStaffPool } from "../../../../lib/server/db/staff-pool.ts";
import { z } from "zod";
import { isTravelDate } from "../../../dat-ve/_lib/booking-search.ts";
import { tripSaleState } from "../../../_lib/ticket-sale.ts";
import { SEAT_CODE } from "../../../ve-xe/_lib/seat-layout.ts";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "../../../ve-xe/_lib/ticket-data.ts";
import { bookingTransaction, cancelBooking, insertBooking, lockBookableTrips, priceBooking, recordBookingPayment, recordTicketRefund, updateBookingCustomer } from "../../../../lib/server/db/passenger-bookings.ts";
import { readBookings, readTicketCatalog } from "../../../../lib/server/db/relational-workspace-state.ts";
import { readPracticeTicketCatalog } from "../../../../lib/server/db/passenger-catalog.ts";
import { bookingBasePath } from "../../../../lib/booking-demo-path.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { bookingIdInput, customerEmailInput, customerPhoneInput, editPassengerBookingInput,
  parcelNoteInput, parcelQuantityInput, transferLocationFields, validTransferLocation } from "../../../../lib/server/http/passenger-booking-input.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { primaryVNPayCheckoutEnabled } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { practiceSelected } from "../../../../lib/server/db/practice.ts";
import { requestVNPayBookings } from "../../../../lib/server/payments/vnpay-manager-bookings.ts";
import { bookingCommandPermission, bookingForStaff } from "../../../../lib/staff-access.ts";
import { requireManager } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";
import { getOrCreateCounterContact, lockCustomerRegistry, readGoogleCustomerContacts } from "../../../../lib/server/db/customer-identity.ts";

const counterBooking = z.strictObject({
  tripId: z.string().regex(/^TRP-[A-Z0-9-]{5,22}$/),
  seats: z.array(z.string().regex(SEAT_CODE)).min(1).max(10),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: customerPhoneInput,
  customerEmail: customerEmailInput,
  ...transferLocationFields,
  parcelQuantity: parcelQuantityInput,
  parcelNote: parcelNoteInput,
  bookingChannel: z.enum(["Tại quầy", "Điện thoại", "Đại lý"]),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  paymentMethod: z.enum(PAYMENT_METHODS),
}).refine(validTransferLocation, "Điểm trung chuyển cần có địa chỉ.");

export async function GET(request: Request) {
  try {
    const { role } = await requireManager("booking:read");
    const preview = role === "manager" && await practiceSelected();
    const params = new URL(request.url).searchParams;
    if (params.get("view") === "trips") {
      let catalog = await readTicketCatalog(getStaffPool());
      const now = Date.now();
      const isOpen = (trip: typeof catalog.trips[number]) => tripSaleState(trip, now) === "open";
      let trips = catalog.trips.filter(isOpen);
      let practiceListing = false;
      if (!trips.length && role === "manager" && !preview && !bookingBasePath) {
        catalog = await readPracticeTicketCatalog();
        trips = catalog.trips.filter(isOpen);
        practiceListing = trips.length > 0;
      }
      const routes = new Set(trips.map(trip => trip.routeId));
      return Response.json({ trips, routes: catalog.routes.filter(route => routes.has(route.id)), bookings: [], preview, practiceListing },
        { headers: { "cache-control": "no-store" } });
    }
    const day = params.get("ngay");
    const trip = params.get("chuyen");
    const selectedTrip = trip && /^TRP-[A-Z0-9-]{5,22}$/.test(trip) ? trip : undefined;
    const selection = preview || selectedTrip ? {
      day: isTravelDate(day) ? day : undefined,
      bookingId: bookingIdInput.safeParse(params.get("ve")).data,
      tripId: selectedTrip,
    } : undefined;
    const [catalog, mainBookings, onlineBookings] = await Promise.all([
      readTicketCatalog(getStaffPool()), readBookings(getStaffPool(), false, selection),
      !preview && !selectedTrip && role==="manager" && primaryVNPayCheckoutEnabled() ? requestVNPayBookings({ action: "list" }).catch(() => null) : [],
    ]);
    const owners = [...new Set((onlineBookings ?? []).flatMap(({ googleOwnerId }) => googleOwnerId ? [googleOwnerId] : []))];
    const currentContacts = await readGoogleCustomerContacts(owners);
    const linkedBookings = (onlineBookings ?? []).map(({ googleOwnerId, ...booking }) => {
      const customerContact = googleOwnerId ? currentContacts.get(googleOwnerId) : undefined;
      return { ...booking, customerContact, customerProfileId: customerContact?.id };
    });
    const bookings = [...mainBookings, ...linkedBookings].map((booking) => bookingForStaff(role, booking)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const now = Date.now();
    const trips = catalog.trips.filter((trip) => tripSaleState(trip, now) === "open");
    return Response.json({ ...catalog, trips, bookings, preview, onlineBookingsUnavailable: onlineBookings === null }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireManager("booking:create");
    requireSameHostMutation(request);
    const result = counterBooking.safeParse(await readBoundedJson(request));
    if (!result.success) {
      const issue = result.error.issues.find(({ path }) => ["customerName", "customerPhone", "customerEmail"].includes(String(path[0])));
      throw new ApplicationError("VALIDATION_FAILED", issue?.message ?? "Kiểm tra thông tin chỗ ngồi, trung chuyển và đồ gửi.");
    }
    const { tripId, seats, ...details } = result.data;
    const id = await bookingTransaction(async (client) => {
      await scopeStaff(client,actor);
      await lockCustomerRegistry(client);
      const customer = await getOrCreateCounterContact(client, details);
      const trips = await lockBookableTrips(client, [tripId]);
      return insertBooking(client, priceBooking(trips.get(tripId), seats, details.transferAddress, details.transferPoint),
        { ...details, customerName: customer.name.slice(0, 100), customerPhone: customer.phone, customerEmail: customer.email },
        undefined, customer.id);
    });
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireManager("booking:read");
    requireSameHostMutation(request);
    const result = z.discriminatedUnion("action", [
      z.strictObject({ id: bookingIdInput, action: z.literal("cancel") }),
      z.strictObject({ id: bookingIdInput, action: z.literal("record-payment"), cashAmount: z.number().int().nonnegative().optional() }),
      z.strictObject({ id: bookingIdInput, action: z.literal("record-refund"), amount: z.number().int().positive(), reference: z.string().trim().min(2).max(100) }),
      editPassengerBookingInput,
    ]).safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra lại thông tin vé và hành khách.");
    const command = result.data;
    const manager = await requireManager(bookingCommandPermission[command.action]);
    if (command.action === "edit-customer" && command.source === "vnpay") {
      if(manager.role!=="manager")throw new ApplicationError("FORBIDDEN","Chỉ quản lý tổng xử lý vé VNPay Sandbox.");
      await requestVNPayBookings(command);
      return new Response(null, { status: 204 });
    }
    await bookingTransaction(async (client) => {
      await scopeStaff(client,manager);
      if (command.action === "edit-customer") return updateBookingCustomer(client, command);
      if (command.action === "record-refund") return recordTicketRefund(client, command.id, manager.id, command.amount, command.reference);
      if (command.action === "record-payment") return recordBookingPayment(client, command.id, command.cashAmount);
      return cancelBooking(client, command.id);
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
