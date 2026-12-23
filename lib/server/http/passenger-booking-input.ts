import { z } from "zod";
import { normalizeBookingPhone } from "../../customer-orders.ts";
import { mapPointSchemaBounds, validPassengerName, validPassengerPhone, validStreetAddress } from "../../passenger-contact.ts";
import { PARCEL_NOTE_MAX, PARCEL_QUANTITY_MAX, TRANSFER_ADDRESS_MAX, TRANSFER_ADDRESS_MIN } from "../../passenger-services.ts";

export const customerNameInput = z.string().trim().refine(validPassengerName, "Nhập họ tên hợp lệ, không dùng số hoặc ký tự đặc biệt.");
export const customerPhoneInput = z.string().trim().refine(validPassengerPhone, "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.")
  .transform(normalizeBookingPhone);
export const requiredEmailInput = z.string().trim().pipe(z.email({ error: "Nhập địa chỉ email đúng định dạng." }).max(254));
export const customerEmailInput = z.union([requiredEmailInput, z.literal("")]).optional();
export const mapPointInput = z.strictObject({
  lat: z.number().min(mapPointSchemaBounds.minLat).max(mapPointSchemaBounds.maxLat),
  lng: z.number().min(mapPointSchemaBounds.minLng).max(mapPointSchemaBounds.maxLng),
});
export const transferAddressInput = z.string().trim().max(TRANSFER_ADDRESS_MAX)
  .refine((value) => validStreetAddress(value, TRANSFER_ADDRESS_MIN), "Nhập tên đường hoặc địa điểm trung chuyển đầy đủ.").nullish();
export const transferLocationFields = { transferAddress: transferAddressInput, transferPoint: mapPointInput.nullish() };
export const validTransferLocation = ({ transferAddress, transferPoint }: { transferAddress?: string | null; transferPoint?: unknown }) =>
  !transferPoint || !!transferAddress;
export const parcelQuantityInput = z.number().int().min(0).max(PARCEL_QUANTITY_MAX).optional();
export const parcelNoteInput = z.string().trim().max(PARCEL_NOTE_MAX).optional();
export const bookingIdInput = z.string().regex(/^[A-Z0-9-]{1,32}$/u);

const bookingSource = z.enum(["main", "vnpay"]).optional();
export const cancelBookingInput = z.strictObject({ id: bookingIdInput, action: z.literal("cancel"), source: bookingSource });
export const refundBookingInput = z.strictObject({
  id: bookingIdInput, action: z.literal("record-refund"), source: bookingSource,
  amount: z.number().int().positive(), reference: z.string().trim().min(2).max(100),
});

export const editPassengerBookingInput = z.strictObject({
  id: bookingIdInput,
  action: z.literal("edit-customer"),
  source: bookingSource,
  customerName: customerNameInput.optional(),
  customerPhone: customerPhoneInput.optional(),
  customerEmail: customerEmailInput,
  ...transferLocationFields,
  parcelQuantity: parcelQuantityInput,
  parcelNote: parcelNoteInput,
}).refine(validTransferLocation, "Điểm trung chuyển cần có địa chỉ.")
  .refine((input) => input.customerName !== undefined && input.customerPhone !== undefined ||
    input.customerName === undefined && input.customerPhone === undefined && input.customerEmail === undefined,
  "Để đổi liên hệ trên vé cũ, hãy nhập họ tên và số điện thoại.");

export type PassengerBookingEdit = z.infer<typeof editPassengerBookingInput>;
