import { z } from "zod";
import { CUSTOMER_TYPES } from "../../../app/khach-hang/_lib/customer-data.ts";
import { normalizeBookingPhone } from "../../customer-orders.ts";

const requiredName = z.string().trim().min(2).max(180);
const email = z.string().trim().toLowerCase().pipe(z.union([z.email().max(254), z.literal("")]));
const phone = z.string().trim().max(32).regex(/^[+0-9 ().-]*$/u).transform(normalizeBookingPhone)
  .pipe(z.string().regex(/^(?:[0-9]{7,15})?$/u));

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
});
