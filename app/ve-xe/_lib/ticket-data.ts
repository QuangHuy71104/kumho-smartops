import { addOperatingDays, clockToMinutes, operatingDate } from "../../_lib/operating-time.ts";
import { seatLayout, seatPositions, type SeatLayout } from "./seat-layout.ts";
import type { MapPoint } from "../../../lib/passenger-contact.ts";
import type { CustomerContact, CustomerContactSource } from "../../../lib/customer-identity.ts";
import { extraDepartureLegs, extraTripKey } from "./extra-service.ts";

export type TicketRoute = {
  id: string;
  origin: string;
  destination: string;
  duration: string;
};

export type TicketTrip = {
  id: string;
  routeId: string;
  date: string;
  departure: string;
  departureAt?: number;
  arrival: string;
  vehicle: string;
  seatLayout?: SeatLayout;
  serviceClass: string;
  pickupPoint: string;
  dropoffPoint: string;
  capacity: number;
  price: number;
  reservedSeats: string[];
};

export type DemoBookingStatus = "Đã giữ chỗ" | "Đã hủy";
export const BOOKING_CHANNELS = ["Tại quầy", "Website", "Điện thoại", "Đại lý"] as const;
export const PAYMENT_STATUSES = ["Đã thanh toán", "Chưa thanh toán"] as const;
export const PAYMENT_METHODS = ["Tiền mặt", "Chuyển khoản", "Thẻ ngân hàng", "Ví điện tử", "Chưa chọn"] as const;

export type BookingChannel = (typeof BOOKING_CHANNELS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type BookingDetails = {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  transferAddress?: string | null;
  transferPoint?: MapPoint | null;
  parcelQuantity?: number;
  parcelNote?: string;
  bookingChannel: BookingChannel;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
};

export type DemoBooking = BookingDetails & {
  source?: "main" | "vnpay";
  customerProfileId?: string;
  customerContactSource?: CustomerContactSource;
  customerContact?: CustomerContact;
  googleOwnerId?: string;
  arrivesAt?: number;
  transferFee?: number;
  onlineStatus?: "pending" | "failed" | "paid" | "review";
  paymentProvider?: "VNPay" | "OnePay" | "QR";
  customerOrderId?: string;
  holdExpiresAt?: string;
  holdExpired?: boolean;
  refundStatus?: "pending" | "refunded";
  refundAmount?: number;
  refundReference?: string;
  refundedAt?: string;
  providerTransaction?: string;
  id: string;
  tripId: string;
  routeLabel: string;
  date: string;
  departure: string;
  seats: string[];
  total: number;
  status: DemoBookingStatus;
  createdAt: string;
};

export type Seat = {
  code: string;
  row: number;
  position: "A" | "B" | "C" | "D";
  deck: number;
  reserved: boolean;
};

export const BOOKING_STORAGE_KEY = "ksops-transport-demo-bookings-v2";
export const DEFAULT_ROUTE_ID = "RT-SG-VT";
export const DEFAULT_TRAVEL_DATE = operatingDate();

const EAST_TERMINAL = "Bến xe Miền Đông Mới";
const WEST_TERMINAL = "Bến xe Miền Tây";
const BUON_MA_THUOT = "Bến xe phía Nam Buôn Ma Thuột";
const CAN_THO = "Bến xe Trung tâm Cần Thơ";
const DA_LAT = "Bến xe Liên tỉnh Đà Lạt";
const PHAN_THIET = "Bến xe Bắc Phan Thiết";
const RACH_GIA = "Bến xe Rạch Giá";
const HA_TIEN = "Bến xe Hà Tiên";
const KIEN_LUONG = "Bến xe Kiên Lương";

export const ticketRoutes: TicketRoute[] = [
  { id: "RT-SG-VT", origin: EAST_TERMINAL, destination: "Bến xe Vũng Tàu", duration: "2 giờ 30 phút" },
  { id: "RT-SG-BMT", origin: EAST_TERMINAL, destination: BUON_MA_THUOT, duration: "6 giờ 15 phút" },
  { id: "RT-VT-SG", origin: "Bến xe Vũng Tàu", destination: EAST_TERMINAL, duration: "2 giờ 35 phút" },
  { id: "RT-SG-CT", origin: WEST_TERMINAL, destination: CAN_THO, duration: "3 giờ 45 phút" },
  { id: "RT-BMT-SG", origin: BUON_MA_THUOT, destination: EAST_TERMINAL, duration: "6 giờ 20 phút" },
  { id: "RT-CT-SG", origin: CAN_THO, destination: WEST_TERMINAL, duration: "3 giờ 50 phút" },
  { id: "RT-SG-DL", origin: EAST_TERMINAL, destination: DA_LAT, duration: "6 giờ 45 phút" },
  { id: "RT-DL-SG", origin: DA_LAT, destination: EAST_TERMINAL, duration: "7 giờ" },
  { id: "RT-SG-PT", origin: EAST_TERMINAL, destination: PHAN_THIET, duration: "3 giờ 45 phút" },
  { id: "RT-PT-SG", origin: PHAN_THIET, destination: EAST_TERMINAL, duration: "4 giờ" },
  { id: "RT-SG-RG", origin: WEST_TERMINAL, destination: RACH_GIA, duration: "5 giờ 45 phút" },
  { id: "RT-RG-SG", origin: RACH_GIA, destination: WEST_TERMINAL, duration: "6 giờ" },
  { id: "RT-SG-HT", origin: WEST_TERMINAL, destination: HA_TIEN, duration: "7 giờ 30 phút" },
  { id: "RT-HT-SG", origin: HA_TIEN, destination: WEST_TERMINAL, duration: "7 giờ 45 phút" },
  { id: "RT-SG-KL", origin: WEST_TERMINAL, destination: KIEN_LUONG, duration: "7 giờ" },
  { id: "RT-KL-SG", origin: KIEN_LUONG, destination: WEST_TERMINAL, duration: "7 giờ 15 phút" },
];

type TripTemplate = Omit<TicketTrip, "id" | "date" | "reservedSeats"> & { key: string };

const VEHICLE_OPTIONS = {
  sleeper: { vehicle: "Giường nằm 34 chỗ", seatLayout: "sleeper", capacity: 34, serviceClass: "Tiêu chuẩn", price: 360000 },
  bunk: { vehicle: "Giường tầng 40 chỗ", seatLayout: "bunk", capacity: 40, serviceClass: "Hai tầng giường", price: 330000 },
  cabin22: { vehicle: "Giường phòng 22 chỗ", seatLayout: "cabin", capacity: 22, serviceClass: "Khoang riêng", price: 420000 },
  cabin24: { vehicle: "Giường phòng 24 chỗ", seatLayout: "cabin", capacity: 24, serviceClass: "Khoang riêng", price: 450000 },
  limousine: { vehicle: "Limousine 18 ghế", seatLayout: "limousine", capacity: 18, serviceClass: "Sơ đồ 2 + 1", price: 175000 },
  coach: { vehicle: "Xe ghế 28 chỗ", seatLayout: "seated", capacity: 28, serviceClass: "Tiêu chuẩn", price: 145000 },
} as const;

const DAILY_TRIPS: TripTemplate[] = [
  { key: "SV0630", routeId: "RT-SG-VT", departure: "06:30", arrival: "09:00", vehicle: "Xe ghế 28 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 3 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe Vũng Tàu", capacity: 28, price: 145000 },
  { key: "SV1400", routeId: "RT-SG-VT", departure: "14:00", arrival: "16:30", vehicle: "Xe ghế 28 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 3 · Bến xe Miền Đông Mới", dropoffPoint: "Văn phòng 192 Nam Kỳ Khởi Nghĩa", capacity: 28, price: 145000 },
  { key: "SB2000", routeId: "RT-SG-BMT", departure: "20:00", arrival: "02:15", pickupPoint: "Quầy đón số 8 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe phía Nam Buôn Ma Thuột", ...VEHICLE_OPTIONS.sleeper },
  { key: "VS1000", routeId: "RT-VT-SG", departure: "10:00", arrival: "12:35", vehicle: "Xe ghế 24 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 2 · Bến xe Vũng Tàu", dropoffPoint: "Bến xe Miền Đông Mới", capacity: 24, price: 145000 },
  { key: "SC0800", routeId: "RT-SG-CT", departure: "08:00", arrival: "11:45", vehicle: "Xe ghế 28 chỗ", serviceClass: "Linh hoạt", pickupPoint: "Quầy đón số 2 · Bến xe Miền Tây", dropoffPoint: "Bến xe Trung tâm Cần Thơ", capacity: 28, price: 210000 },
  { key: "SB2230", routeId: "RT-SG-BMT", departure: "22:30", arrival: "04:45", pickupPoint: "Quầy đón số 8 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe phía Nam Buôn Ma Thuột", ...VEHICLE_OPTIONS.cabin24 },
];

// Additional departures by day of week, Monday through Sunday.
const WEEKLY_DEPARTURES: Record<string, ReadonlyArray<readonly string[]> | undefined> = {
  SV0630: [
    ["09:15", "17:30"], ["10:15", "16:45"], ["09:45", "17:15"], ["10:30", "18:00"],
    ["08:45", "16:30", "19:00"], ["07:45", "10:00", "15:30", "18:30"], ["08:30", "11:00", "16:00"],
  ],
  SB2000: [
    ["07:30"], ["08:30"], ["07:45"], ["09:00"],
    ["07:30", "16:30"], ["08:00", "14:30"], ["09:30", "17:00"],
  ],
  VS1000: [
    ["07:00", "16:30"], ["07:30", "17:00"], ["06:45", "16:45"], ["08:00", "17:30"],
    ["07:15", "16:15", "19:00"], ["08:30", "13:30", "18:00"], ["08:15", "14:30", "17:15", "19:30"],
  ],
  SC0800: [
    ["13:30"], ["14:15"], ["13:00"], ["15:00"],
    ["12:30", "17:30"], ["10:30", "15:30", "18:00"], ["11:00", "16:30", "18:45"],
  ],
};

type VehicleOption = keyof typeof VEHICLE_OPTIONS;
type ExtraRouteTimetable = {
  routeId: string;
  durationMinutes: number;
  fare: number;
  vehicles: readonly [VehicleOption, VehicleOption];
  daily: readonly [string, string];
  extra: readonly [string, string, string, string, string, string, string];
  saturday: string;
};

// Times and fares are part of the local booking timetable. Extra times run Monday through Sunday.
const EXTRA_ROUTE_TIMETABLES: readonly ExtraRouteTimetable[] = [
  { routeId: "RT-BMT-SG", durationMinutes: 380, fare: 360000, vehicles: ["bunk", "cabin22"], daily: ["08:15", "21:30"],
    extra: ["13:00", "14:15", "13:45", "15:00", "17:00", "15:30", "18:00"], saturday: "22:45" },
  { routeId: "RT-CT-SG", durationMinutes: 230, fare: 210000, vehicles: ["coach", "limousine"], daily: ["07:00", "17:30"],
    extra: ["10:15", "11:00", "12:30", "13:10", "14:15", "10:45", "15:00"], saturday: "19:00" },
  { routeId: "RT-SG-DL", durationMinutes: 405, fare: 340000, vehicles: ["sleeper", "cabin24"], daily: ["07:15", "22:15"],
    extra: ["12:20", "13:15", "14:30", "15:30", "19:45", "13:45", "20:30"], saturday: "23:15" },
  { routeId: "RT-DL-SG", durationMinutes: 420, fare: 340000, vehicles: ["bunk", "cabin22"], daily: ["08:00", "22:00"],
    extra: ["13:15", "12:15", "15:15", "16:40", "18:30", "13:50", "16:15"], saturday: "23:00" },
  { routeId: "RT-SG-PT", durationMinutes: 225, fare: 190000, vehicles: ["coach", "limousine"], daily: ["06:45", "16:00"],
    extra: ["09:30", "11:20", "10:15", "12:15", "13:30", "10:45", "14:00"], saturday: "18:15" },
  { routeId: "RT-PT-SG", durationMinutes: 240, fare: 190000, vehicles: ["limousine", "coach"], daily: ["07:30", "17:15"],
    extra: ["11:15", "10:30", "13:00", "14:00", "15:00", "12:00", "16:00"], saturday: "19:30" },
  { routeId: "RT-SG-RG", durationMinutes: 345, fare: 285000, vehicles: ["sleeper", "bunk"], daily: ["07:00", "21:00"],
    extra: ["11:40", "13:00", "12:30", "14:15", "17:15", "15:30", "16:30"], saturday: "22:45" },
  { routeId: "RT-RG-SG", durationMinutes: 360, fare: 285000, vehicles: ["bunk", "sleeper"], daily: ["08:30", "20:30"],
    extra: ["12:00", "12:45", "14:30", "13:20", "16:10", "14:00", "17:00"], saturday: "22:00" },
  { routeId: "RT-SG-HT", durationMinutes: 450, fare: 330000, vehicles: ["sleeper", "cabin22"], daily: ["06:30", "20:45"],
    extra: ["12:00", "11:30", "12:45", "14:30", "18:15", "13:30", "16:15"], saturday: "22:20" },
  { routeId: "RT-HT-SG", durationMinutes: 465, fare: 330000, vehicles: ["bunk", "cabin24"], daily: ["07:00", "21:45"],
    extra: ["12:30", "11:40", "13:45", "15:00", "16:30", "14:15", "17:30"], saturday: "23:15" },
  { routeId: "RT-SG-KL", durationMinutes: 420, fare: 315000, vehicles: ["bunk", "sleeper"], daily: ["08:00", "21:15"],
    extra: ["10:45", "12:00", "12:45", "13:30", "17:40", "14:45", "16:20"], saturday: "22:30" },
  { routeId: "RT-KL-SG", durationMinutes: 435, fare: 315000, vehicles: ["sleeper", "bunk"], daily: ["06:45", "19:45"],
    extra: ["11:30", "12:30", "10:50", "14:30", "15:50", "13:15", "17:15"], saturday: "21:30" },
];

const routeById = new Map(ticketRoutes.map((route) => [route.id, route]));
const extraServices = EXTRA_ROUTE_TIMETABLES.map((service) => {
  const route = routeById.get(service.routeId);
  if (!route) throw new Error("Missing ticket route for " + service.routeId);
  return { service, route, keyPrefix: route.id.slice(3).replaceAll("-", "") };
});

export const TRAVEL_DATES = Array.from({ length: 7 }, (_, index) => addOperatingDays(DEFAULT_TRAVEL_DATE, index));

function ticketTrip(date: string, { key, ...template }: TripTemplate): TicketTrip {
  return { seatLayout: "seated", ...template, id: `TRP-${date.replaceAll("-", "").slice(2)}-${key}`, date, reservedSeats: [] };
}

function departureVehicle(trip: TripTemplate, departure: string, index: number) {
  if (trip.routeId === "RT-SG-BMT") return index === 0 ? VEHICLE_OPTIONS.bunk : VEHICLE_OPTIONS.cabin22;
  if (trip.routeId === "RT-SG-CT") {
    return departure >= "16:00" ? { ...VEHICLE_OPTIONS.sleeper, price: 260000 } : { ...VEHICLE_OPTIONS.limousine, price: 245000 };
  }
  return index % 2 === 0 ? VEHICLE_OPTIONS.limousine : trip;
}

function arrivalTime(departure: string, journeyMinutes: number) {
  const minutes = (clockToMinutes(departure) + journeyMinutes) % 1440;
  return [Math.floor(minutes / 60), minutes % 60].map((value) => String(value).padStart(2, "0")).join(":");
}

function departuresFor(date: string): TicketTrip[] {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const extraTrips = DAILY_TRIPS.flatMap((trip) => {
    const journeyMinutes = (clockToMinutes(trip.arrival) - clockToMinutes(trip.departure) + 1440) % 1440;
    return (WEEKLY_DEPARTURES[trip.key]?.[weekday] ?? []).map((departure, index) => ticketTrip(date, {
      ...trip, ...departureVehicle(trip, departure, index), key: `${trip.key.slice(0, 2)}${departure.replace(":", "")}`,
      departure, arrival: arrivalTime(departure, journeyMinutes),
    }));
  });
  const additionalTrips = extraServices.flatMap(({ route, service, keyPrefix }) => {
    const departures = [...service.daily, service.extra[weekday]];
    if (weekday === 5) departures.push(service.saturday);
    return departures.map((departure, index) => {
      const vehicle = service.vehicles[index % 2];
      const premium = vehicle === "limousine" ? 40000 : vehicle.startsWith("cabin") ? 80000 : 0;
      return ticketTrip(date, {
        ...VEHICLE_OPTIONS[vehicle], key: keyPrefix + departure.replace(":", ""), routeId: route.id, departure,
        arrival: arrivalTime(departure, service.durationMinutes), price: service.fare + premium,
        pickupPoint: route.origin, dropoffPoint: route.destination,
      });
    });
  });
  const staffedDepartures = extraDepartureLegs(date).map((leg) => {
    const route = routeById.get(leg.routeId)!;
    return ticketTrip(date, {
      ...VEHICLE_OPTIONS[leg.vehicle], key: extraTripKey(leg), routeId: leg.routeId, departure: leg.departure,
      arrival: arrivalTime(leg.departure, leg.minutes), price: leg.price, pickupPoint: route.origin, dropoffPoint: route.destination,
    });
  });
  return [...DAILY_TRIPS.map((trip) => ticketTrip(date, trip)), ...extraTrips, ...additionalTrips, ...staffedDepartures];
}

export function buildTicketTrips(today = operatingDate()): TicketTrip[] {
  return Array.from({ length: 7 }, (_, index) => addOperatingDays(today, index)).flatMap(departuresFor);
}

export const ticketTrips = buildTicketTrips(DEFAULT_TRAVEL_DATE);

export function routeLabel(route: TicketRoute) {
  return `${route.origin} → ${route.destination}`;
}

export function routeForTrip(trip: TicketTrip) {
  return ticketRoutes.find((route) => route.id === trip.routeId) ?? ticketRoutes[0];
}

export function tripsFor(routeId: string, date: string) {
  return ticketTrips.filter((trip) => trip.routeId === routeId && trip.date === date);
}

function locallyHeldSeats(bookings: DemoBooking[], tripId: string) {
  return bookings
    .filter((booking) => booking.tripId === tripId && booking.status === "Đã giữ chỗ")
    .flatMap((booking) => booking.seats);
}

function locallyCancelledSeats(bookings: DemoBooking[], tripId: string) {
  return bookings
    .filter((booking) => booking.tripId === tripId && booking.status === "Đã hủy")
    .flatMap((booking) => booking.seats);
}

export function bookingForSeat(bookings: DemoBooking[], tripId: string, seatCode: string) {
  return bookings.find((booking) => booking.tripId === tripId
    && booking.status === "Đã giữ chỗ"
    && booking.seats.includes(seatCode)) ?? null;
}

export function seatsFor(trip: TicketTrip, bookings: DemoBooking[] = []): Seat[] {
  const cancelledSeats = new Set(locallyCancelledSeats(bookings, trip.id));
  const reservedSeats = new Set([
    ...trip.reservedSeats.filter((seat) => !cancelledSeats.has(seat)),
    ...locallyHeldSeats(bookings, trip.id),
  ]);
  return seatPositions(seatLayout(trip.seatLayout), trip.capacity).map((seat) => ({ ...seat, reserved: reservedSeats.has(seat.code) }));
}

export function availableSeatCount(trip: TicketTrip, bookings: DemoBooking[] = []) {
  return trip.capacity - seatsFor(trip, bookings).filter((seat) => seat.reserved).length;
}

export function formatDemoPrice(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(value);
}

export function formatTravelDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Chưa chọn ngày";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function decodeDemoBooking(value: unknown): DemoBooking | null {
  if (typeof value !== "object" || value === null) return null;
  const booking = value as Record<string, unknown>;
  if (typeof booking.id !== "string" || !/^BK-[A-Z0-9-]{6,40}$/u.test(booking.id) || typeof booking.tripId !== "string") return null;
  const trip = ticketTrips.find((item) => item.id === booking.tripId);
  if (!trip || !Array.isArray(booking.seats) || booking.seats.length < 1 || booking.seats.length > trip.capacity) return null;
  const validSeatCodes = new Set(seatsFor(trip).map((seat) => seat.code));
  const seatCodes = booking.seats.filter((seat): seat is string => typeof seat === "string");
  if (seatCodes.length !== booking.seats.length || new Set(seatCodes).size !== seatCodes.length || seatCodes.some((seat) => !validSeatCodes.has(seat))) return null;

  const baseIsValid = typeof booking.routeLabel === "string"
    && booking.routeLabel === routeLabel(routeForTrip(trip))
    && booking.date === trip.date
    && booking.departure === trip.departure
    && typeof booking.createdAt === "string"
    && booking.createdAt.length <= 80
    && typeof booking.total === "number"
    && Number.isFinite(booking.total)
    && booking.total === trip.price * seatCodes.length
    && (booking.status === "Đã giữ chỗ" || booking.status === "Đã hủy");
  if (!baseIsValid) return null;

  const customerName = typeof booking.customerName === "string" ? booking.customerName.trim() : "Khách tại quầy";
  const customerPhone = typeof booking.customerPhone === "string" ? booking.customerPhone.trim() : "Chưa cập nhật";
  const bookingChannel = BOOKING_CHANNELS.includes(booking.bookingChannel as BookingChannel)
    ? booking.bookingChannel as BookingChannel
    : "Tại quầy";
  const paymentStatus = PAYMENT_STATUSES.includes(booking.paymentStatus as PaymentStatus)
    ? booking.paymentStatus as PaymentStatus
    : "Chưa thanh toán";
  const paymentMethod = PAYMENT_METHODS.includes(booking.paymentMethod as PaymentMethod)
    ? booking.paymentMethod as PaymentMethod
    : "Chưa chọn";

  if (!customerName || customerName.length > 100 || !customerPhone || customerPhone.length > 32) return null;

  return {
    id: booking.id as string,
    tripId: booking.tripId as string,
    routeLabel: booking.routeLabel as string,
    date: booking.date as string,
    departure: booking.departure as string,
    seats: seatCodes,
    total: booking.total as number,
    status: booking.status as DemoBookingStatus,
    createdAt: booking.createdAt as string,
    customerName,
    customerPhone,
    bookingChannel,
    paymentStatus,
    paymentMethod,
  };
}

export function decodeDemoBookings(value: unknown): DemoBooking[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const decoded = value.map(decodeDemoBooking);
  return decoded.every((booking): booking is DemoBooking => booking !== null) ? decoded : null;
}

export function createDemoBooking(
  trip: TicketTrip,
  seats: string[],
  timestamp: number,
  details: BookingDetails = {
    customerName: "Khách tại quầy",
    customerPhone: "Chưa cập nhật",
    bookingChannel: "Tại quầy",
    paymentStatus: "Chưa thanh toán",
    paymentMethod: "Chưa chọn",
  },
): DemoBooking {
  const route = routeForTrip(trip);
  const uniqueSeats = [...new Set(seats)].sort();
  return {
    id: `BK-${operatingDate(new Date(timestamp)).replaceAll("-", "").slice(2)}-${String(timestamp).slice(-6)}`,
    tripId: trip.id,
    routeLabel: routeLabel(route),
    date: trip.date,
    departure: trip.departure,
    seats: uniqueSeats,
    total: trip.price * uniqueSeats.length,
    status: "Đã giữ chỗ",
    createdAt: "Vừa tạo",
    customerName: details.customerName.trim(),
    customerPhone: details.customerPhone.trim(),
    bookingChannel: details.bookingChannel,
    paymentStatus: details.paymentStatus,
    paymentMethod: details.paymentMethod,
  };
}
