import { z } from "zod";
import { normalizeBookingPhone } from "../../customer-orders.ts";
import { PARCEL_NOTE_MAX, PARCEL_QUANTITY_MAX, TRANSFER_ADDRESS_MAX, TRANSFER_ADDRESS_MIN } from "../../passenger-services.ts";

export const customerNameInput = z.string().trim().min(2).max(100);
export const customerPhoneInput = z.string().trim().max(32).regex(/^[+0-9 ().-]+$/u)
  .transform(normalizeBookingPhone).pipe(z.string().regex(/^[0-9]{7,15}$/u));
export const customerEmailInput = z.string().trim().pipe(z.union([z.email().max(320), z.literal("")])).optional();
export const transferAddressInput = z.string().trim().min(TRANSFER_ADDRESS_MIN).max(TRANSFER_ADDRESS_MAX).nullish();
export const parcelQuantityInput = z.number().int().min(0).max(PARCEL_QUANTITY_MAX).optional();
export const parcelNoteInput = z.string().trim().max(PARCEL_NOTE_MAX).optional();
export const bookingIdInput = z.string().regex(/^[A-Z0-9-]{1,32}$/u);

export const editPassengerBookingInput = z.strictObject({
  id: bookingIdInput,
  action: z.literal("edit-customer"),
  source: z.enum(["main", "vnpay"]).optional(),
  customerName: customerNameInput,
  customerPhone: customerPhoneInput,
  customerEmail: customerEmailInput,
  transferAddress: transferAddressInput,
  parcelQuantity: parcelQuantityInput,
  parcelNote: parcelNoteInput,
});

export type PassengerBookingEdit = z.infer<typeof editPassengerBookingInput>;
