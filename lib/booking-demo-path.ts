export const BOOKING_DEMO_PATH = "/dat-ve-online";
export const LEGACY_BOOKING_DEMO_PATH = "/dung-thu";
export const VNPAY_CALLBACK_PATH = "/api/customer/payments/vnpay";
export const bookingBasePath = process.env.NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO === "1" ? BOOKING_DEMO_PATH : "";

export function bookingPath(path: string) {
  return bookingBasePath + path;
}
