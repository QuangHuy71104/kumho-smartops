export const PHONE_PATTERN = "\\+?[0-9.\\x20\\x28\\x29\\x2d]{7,32}";
const phonePattern = /^\+?[0-9 ().-]+$/u;
const namePattern = /^(?=.*\p{L})[\p{L}\p{M} .’'-]+$/u;

export function validPassengerName(value: string, maxLength = 100) {
  const name = value.trim();
  return name.length >= 2 && name.length <= maxLength && namePattern.test(name);
}

export function validPassengerPhone(value: string) {
  const phone = value.trim();
  const digits = phone.replace(/\D/gu, "");
  return phone.length <= 32 && phonePattern.test(phone) && /^\d{7,15}$/u.test(digits) && !/^(\d)\1+$/u.test(digits);
}

export function phoneLink(value: string) {
  if (!validPassengerPhone(value)) return undefined;
  return "tel:" + value.trim().replace(/[^+0-9]/gu, "");
}

export function formatContactPhone(value: string) {
  const example = /^1(202|312|415|617|646)555(01[0-9]{2})$/u.exec(value.replace(/[^0-9]/gu, ""));
  return example ? `+1 (${example[1]}) 555-${example[2]}` : value;
}

export function validStreetAddress(value: string, minLength: number) {
  const address = value.trim();
  return address.length >= minLength && /\p{L}/u.test(address) && /\s/u.test(address);
}

export const PROFILE_REQUIRED = "Vui lòng hoàn tất thông tin tài khoản trước khi đặt vé.";
export const PROFILE_SETUP = "/tai-khoan?hoan-tat=1";

export const mapPointSchemaBounds = { minLat: -85, maxLat: 85, minLng: -180, maxLng: 180 } as const;
export type MapPoint = { lat: number; lng: number };

export function mapPoint(lat: unknown, lng: unknown): MapPoint | null {
  const { minLat, maxLat, minLng, maxLng } = mapPointSchemaBounds;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) ||
    lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function mapPointHref(point: MapPoint) {
  return "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: `${point.lat},${point.lng}` });
}
