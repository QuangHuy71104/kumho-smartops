import assert from "node:assert/strict";
import test from "node:test";
import { linkChatAnswer } from "../app/(public)/_lib/chatbot-links.ts";
import { mapPoint, PHONE_PATTERN, validPassengerName, validPassengerPhone } from "../lib/passenger-contact.ts";
import { containsSupportContact } from "../lib/support-request.ts";
import { customerPhoneInput, requiredEmailInput, editPassengerBookingInput } from "../lib/server/http/passenger-booking-input.ts";
import { customerReturn, profileSetupHref } from "../lib/supabase/customer-return.ts";
import { isCustomerContactLocked } from "../lib/customer-identity.ts";

test("Bíp makes public contact details and approved page references clickable", () => {
  const text = "Gọi 1900 6065 hay +84 903 580 000, gửi tới lienhe@kumhosamco.com.vn, hoặc mở Tra cứu vé. Mã 190060652026 và 099 123 4567.";
  const parts = linkChatAnswer(text, [{ label: "Tra cứu vé", href: "/tra-cuu-ve" }]);
  assert.equal(parts.map((part) => part.text).join(""), text);
  assert.deepEqual(parts.flatMap(({ href }) => href ? [href] : []), [
    "tel:19006065", "tel:0903580000", "mailto:lienhe@kumhosamco.com.vn", "/tra-cuu-ve",
  ]);
  assert.deepEqual(linkChatAnswer("https://example.com", []), [{ text: "https://example.com" }]);
});

test("contact inputs validate and normalize names, phone numbers and emails", () => {
  assert.equal(validPassengerName("Nguyễn Trần"), true);
  assert.equal(validPassengerName("김민지"), true);
  assert.equal(validPassengerName("Nguyễn 123"), false);
  assert.equal(new RegExp(`^(?:${PHONE_PATTERN})$`, "v").test("+84 903 580 000"), true);
  assert.equal(customerPhoneInput.parse("+84 903 580 000"), "0903580000");
  assert.equal(validPassengerPhone("09+03580000"), false);
  assert.equal(validPassengerPhone("0000000000"), false);
  assert.equal(requiredEmailInput.safeParse("guest@").success, false);
  assert.equal(requiredEmailInput.parse(" guest@example.com "), "guest@example.com");
});

test("anonymous intake spots contact details and Google onboarding retains only approved destinations", () => {
  for (const message of ["Email guest@example.com", "SĐT 0903 580 000", "Mã KGO-261209-A12345B678"]) {
    assert.equal(containsSupportContact(message), true);
  }
  assert.equal(containsSupportContact("Chuyến 07:30, ngày 09/12/2026"), false);
  assert.equal(customerReturn("/lien-he#request-heading"), "/lien-he#request-heading");
  assert.equal(new URL(profileSetupHref("/gio-ve"), "https://example.test").searchParams.get("next"), "/gio-ve");
  assert.equal(new URL(profileSetupHref("//example.com"), "https://example.test").searchParams.get("next"), "/");
});

test("transfer pins require bounded coordinates and a transfer address", () => {
  const point = mapPoint(10.786444321, 106.70472);
  const input = { id: "BK-1", action: "edit-customer", customerName: "Nguyễn An", customerPhone: "0903580000" };
  assert.deepEqual(point, { lat: 10.786444, lng: 106.70472 });
  assert.equal(editPassengerBookingInput.safeParse({ ...input, transferPoint: point }).success, false);
  assert.equal(editPassengerBookingInput.safeParse({ ...input, transferAddress: "12345678" }).success, false);
  assert.equal(editPassengerBookingInput.safeParse({ ...input, transferAddress: "Bến xe Miền Đông", transferPoint: point }).success, true);
  assert.equal(mapPoint(91, 106), null);
});

test("linked booking contacts use their profile while operational edits can omit personal fields", () => {
  assert.equal(isCustomerContactLocked({ customerContactSource: "google" }), true);
  assert.equal(isCustomerContactLocked({ customerProfileId: "KH-TEST", customerContactSource: "staff" }), true);
  assert.equal(isCustomerContactLocked({ customerContactSource: "staff" }), false);
  const command = { id: "BK-1", action: "edit-customer", parcelQuantity: 1 };
  assert.equal(editPassengerBookingInput.safeParse(command).success, true);
  assert.equal(editPassengerBookingInput.safeParse({ ...command, customerEmail: "" }).success, false);
});
