import type { MapPoint } from "../../../lib/passenger-contact.ts";

export const MAX_AVATAR_BYTES = 1024 * 1024;
export const avatarTypes = ["image/jpeg", "image/png"];
export const genderOptions = ["male", "female", "other", "undisclosed"] as const;
export const avatarPath = "/api/customer/profile/avatar";

export type ProfileGender = typeof genderOptions[number];
export type ProfileFields = {
  name: string;
  phone: string;
  gender: ProfileGender | "";
  birthDate: string;
  address: string;
  addressPoint: MapPoint | null;
  occupation: string;
};

export type PassengerProfile = ProfileFields & { avatarUrl: string | null; checkoutConfirmed: boolean };

export function profileInitials(name: string) {
  return name.trim().split(/\s+/u).slice(-2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("vi") || "K";
}
