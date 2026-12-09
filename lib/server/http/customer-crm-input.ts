import { z } from "zod";
import { CUSTOMER_TYPES } from "../../../app/khach-hang/_lib/customer-data.ts";
import { validPassengerName } from "../../passenger-contact.ts";
import { customerPhoneInput, requiredEmailInput } from "./passenger-booking-input.ts";

const requiredName = z.string().trim().min(2).max(180);
const email = z.string().trim().toLowerCase().pipe(z.union([requiredEmailInput, z.literal("")]));
const phone = z.string().trim().pipe(z.union([customerPhoneInput, z.literal("")]));

export const customerProfileInput = z.strictObject({
  displayName: requiredName,
  type: z.enum(CUSTOMER_TYPES),
  email,
  phone,
  address: z.string().trim().max(300),
  owner: z.string().trim().max(120),
  servicePreference: z.string().trim().max(180),
  tags: z.array(z.string().trim().min(1).max(60)).max(12).transform((values) => [...new Set(values)]),
  note: z.string().trim().max(2000),
}).refine(({ type, displayName }) => type !== "Cá nhân" || validPassengerName(displayName, 180), {
  path: ["displayName"], error: "Họ và tên cá nhân không được chứa số hoặc ký tự đặc biệt.",
});
