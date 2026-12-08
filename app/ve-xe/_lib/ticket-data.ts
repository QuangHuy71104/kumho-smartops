import { addOperatingDays, clockToMinutes, operatingClock, operatingDate } from "../../_lib/operating-time.ts";
import { seatLayout, seatPositions, type SeatLayout } from "./seat-layout.ts";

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
  parcelQuantity?: number;
  parcelNote?: string;
  bookingChannel: BookingChannel;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
};

export type DemoBooking = BookingDetails & {
  source?: "main" | "vnpay";
  transferFee?: number;
  onlineStatus?: "pending" | "failed" | "paid" | "review";
  paymentProvider?: "VNPay" | "OnePay" | "QR";
  customerOrderId?: string;
  refundStatus?: "pending" | "refunded";
  refundAmount?: number;
  refundReference?: string;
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

export const ticketRoutes: TicketRoute[] = [
  { id: "RT-SG-VT", origin: "Bến xe Miền Đông Mới", destination: "Bến xe Vũng Tàu", duration: "2 giờ 30 phút" },
  { id: "RT-SG-BMT", origin: "Bến xe Miền Đông Mới", destination: "Bến xe phía Nam Buôn Ma Thuột", duration: "6 giờ 15 phút" },
  { id: "RT-VT-SG", origin: "Bến xe Vũng Tàu", destination: "Bến xe Miền Đông Mới", duration: "2 giờ 35 phút" },
  { id: "RT-SG-CT", origin: "Bến xe Miền Đông Mới", destination: "Bến xe Trung tâm Cần Thơ", duration: "3 giờ 45 phút" },
];

type TripTemplate = Omit<TicketTrip, "id" | "date"> & { key: string };

const VEHICLE_OPTIONS = {
  sleeper: { vehicle: "Giường nằm 34 chỗ", seatLayout: "sleeper", capacity: 34, serviceClass: "Tiêu chuẩn", price: 360000 },
  bunk: { vehicle: "Giường tầng 40 chỗ", seatLayout: "bunk", capacity: 40, serviceClass: "Hai tầng giường", price: 330000 },
  cabin22: { vehicle: "Giường phòng 22 chỗ", seatLayout: "cabin", capacity: 22, serviceClass: "Khoang riêng", price: 420000 },
  cabin24: { vehicle: "Giường phòng 24 chỗ", seatLayout: "cabin", capacity: 24, serviceClass: "Khoang riêng", price: 450000 },
  limousine: { vehicle: "Limousine 18 ghế", seatLayout: "limousine", capacity: 18, serviceClass: "Sơ đồ 2 + 1", price: 175000 },
} as const;

const DAILY_TRIPS: TripTemplate[] = [
  { key: "SV0630", routeId: "RT-SG-VT", departure: "06:30", arrival: "09:00", vehicle: "Xe ghế 28 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 3 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe Vũng Tàu", capacity: 28, price: 145000, reservedSeats: ["A01", "B01"] },
  { key: "SV1400", routeId: "RT-SG-VT", departure: "14:00", arrival: "16:30", vehicle: "Xe ghế 28 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 3 · Bến xe Miền Đông Mới", dropoffPoint: "Văn phòng 192 Nam Kỳ Khởi Nghĩa", capacity: 28, price: 145000, reservedSeats: ["A02", "D02"] },
  { key: "SB2000", routeId: "RT-SG-BMT", departure: "20:00", arrival: "02:15", pickupPoint: "Quầy đón số 8 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe phía Nam Buôn Ma Thuột", reservedSeats: ["A01", "C03"], ...VEHICLE_OPTIONS.sleeper },
  { key: "VS1000", routeId: "RT-VT-SG", departure: "10:00", arrival: "12:35", vehicle: "Xe ghế 24 chỗ", serviceClass: "Tiêu chuẩn", pickupPoint: "Quầy đón số 2 · Bến xe Vũng Tàu", dropoffPoint: "Bến xe Miền Đông Mới", capacity: 24, price: 145000, reservedSeats: ["B01", "D04"] },
  { key: "SC0800", routeId: "RT-SG-CT", departure: "08:00", arrival: "11:45", vehicle: "Xe ghế 28 chỗ", serviceClass: "Linh hoạt", pickupPoint: "Quầy đón số 2 · Bến xe Miền Tây", dropoffPoint: "Bến xe Trung tâm Cần Thơ", capacity: 28, price: 210000, reservedSeats: ["A01", "B05"] },
  { key: "SB2230", routeId: "RT-SG-BMT", departure: "22:30", arrival: "04:45", pickupPoint: "Quầy đón số 8 · Bến xe Miền Đông Mới", dropoffPoint: "Bến xe phía Nam Buôn Ma Thuột", reservedSeats: [], ...VEHICLE_OPTIONS.cabin24 },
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

export const TRAVEL_DATES = Array.from({ length: 7 }, (_, index) => addOperatingDays(DEFAULT_TRAVEL_DATE, index));

function ticketTrip(date: string, { key, ...template }: TripTemplate): TicketTrip {
  return { seatLayout: "seated", ...template, id: `TRP-${date.replaceAll("-", "").slice(2)}-${key}`, date };
}

function departureVehicle(trip: TripTemplate, departure: string, index: number) {
  if (trip.routeId === "RT-SG-BMT") return index === 0 ? VEHICLE_OPTIONS.bunk : VEHICLE_OPTIONS.cabin22;
  if (trip.routeId === "RT-SG-CT") {
    return departure >= "16:00" ? { ...VEHICLE_OPTIONS.sleeper, price: 260000 } : { ...VEHICLE_OPTIONS.limousine, price: 245000 };
  }
  return index % 2 === 0 ? VEHICLE_OPTIONS.limousine : trip;
}

function departuresFor(date: string): TicketTrip[] {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const extraTrips = DAILY_TRIPS.flatMap((trip) => {
    const journeyMinutes = (clockToMinutes(trip.arrival) - clockToMinutes(trip.departure) + 1440) % 1440;
    return (WEEKLY_DEPARTURES[trip.key]?.[weekday] ?? []).map((departure, index) => {
      const arrivalMinutes = (clockToMinutes(departure) + journeyMinutes) % 1440;
      const hour = String(Math.floor(arrivalMinutes / 60)).padStart(2, "0");
      const minute = String(arrivalMinutes % 60).padStart(2, "0");
      return ticketTrip(date, {
        ...trip, ...departureVehicle(trip, departure, index), key: `${trip.key.slice(0, 2)}${departure.replace(":", "")}`,
        departure, arrival: `${hour}:${minute}`, reservedSeats: [],
      });
    });
  });
  return [...DAILY_TRIPS.map((trip) => ticketTrip(date, trip)), ...extraTrips];
}

export function buildTicketTrips(today = operatingDate()): TicketTrip[] {
  return Array.from({ length: 7 }, (_, index) => addOperatingDays(today, index)).flatMap(departuresFor);
}

export const ticketTrips = buildTicketTrips(DEFAULT_TRAVEL_DATE);

const FIXTURE_CUSTOMERS = [
  "Nguyễn Minh Anh",
  "Trần Gia Hân",
  "Lê Hoàng Phúc",
  "Phạm Ngọc Lan",
  "Võ Quốc Bảo",
  "Đặng Thu Trang",
  "Bùi Đức Minh",
  "Huỳnh Thanh Thảo",
  "Ngô Gia Huy",
  "Đỗ Khánh Linh",
  "Trương Nhật Nam",
] as const;

const fixtureTrips = TRAVEL_DATES.flatMap((date) => DAILY_TRIPS.map((trip) => ticketTrip(date, trip)));
const fixtureBookings = fixtureTrips.flatMap((trip, tripIndex) => {
  const route = ticketRoutes.find((item) => item.id === trip.routeId) ?? ticketRoutes[0];
  return trip.reservedSeats.map((seat, seatIndex) => {
    const fixtureIndex = tripIndex * 7 + seatIndex;
    const paymentStatus: PaymentStatus = fixtureIndex % 3 === 0 ? "Chưa thanh toán" : "Đã thanh toán";
    const paymentMethod: PaymentMethod = paymentStatus === "Chưa thanh toán"
      ? fixtureIndex % 2 === 0 ? "Chuyển khoản" : "Chưa chọn"
      : (["Tiền mặt", "Chuyển khoản", "Thẻ ngân hàng", "Ví điện tử"] as const)[fixtureIndex % 4];

    return {
      id: `BK-${trip.date.replaceAll("-", "").slice(2)}-${String(tripIndex + 1).padStart(2, "0")}${seatIndex + 1}`,
      tripId: trip.id,
      routeLabel: `${route.origin} → ${route.destination}`,
      date: trip.date,
      departure: trip.departure,
      seats: [seat],
      total: trip.price,
      status: "Đã giữ chỗ" as const,
      createdAt: trip.date === DEFAULT_TRAVEL_DATE ? operatingClock() : "Đặt trước",
      customerName: FIXTURE_CUSTOMERS[fixtureIndex % FIXTURE_CUSTOMERS.length],
      customerPhone: `09${(fixtureIndex % 8) + 1}${String(1200000 + fixtureIndex).slice(-7)}`,
      bookingChannel: BOOKING_CHANNELS[fixtureIndex % BOOKING_CHANNELS.length],
      paymentStatus,
      paymentMethod,
    };
  });
});

export const INITIAL_BOOKINGS: DemoBooking[] = fixtureBookings;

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

export function withSeatBookingFixtures(bookings: DemoBooking[]) {
  const fixtureById = new Map(INITIAL_BOOKINGS.map((booking) => [booking.id, booking]));
  const hydratedBookings = bookings.map((booking) => {
    const fixture = fixtureById.get(booking.id);
    return fixture && booking.customerPhone.includes("•")
      ? { ...booking, customerPhone: fixture.customerPhone }
      : booking;
  });
  const coveredSeatKeys = new Set(
    hydratedBookings.flatMap((booking) => booking.seats.map((seat) => `${booking.tripId}:${seat}`)),
  );
  const missingFixtures = INITIAL_BOOKINGS.flatMap((booking) => {
    const missingSeats = booking.seats.filter((seat) => !coveredSeatKeys.has(`${booking.tripId}:${seat}`));
    if (missingSeats.length === 0) return [];
    const pricePerSeat = booking.total / booking.seats.length;
    return [{
      ...booking,
      id: missingSeats.length === booking.seats.length ? booking.id : `${booking.id}-F`,
      seats: missingSeats,
      total: pricePerSeat * missingSeats.length,
    }];
  });
  return [...hydratedBookings, ...missingFixtures];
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
