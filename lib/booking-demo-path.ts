export const BOOKING_DEMO_PATH = "/dung-thu";
export const bookingBasePath = process.env.NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO === "1" ? BOOKING_DEMO_PATH : "";

export function bookingPath(path: string) {
  return bookingBasePath + path;
}
