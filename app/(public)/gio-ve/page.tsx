import type { Metadata } from "next";
import CustomerBookingSite from "../../dat-ve/CustomerBookingSite";
import { publicBookingProps } from "../../dat-ve/_lib/public-booking";
import { resolveBookingSearch } from "../../dat-ve/_lib/booking-search";
import { operatingDate } from "../../_lib/operating-time";
import { onePayConfig } from "../../../lib/server/payments/onepay";
import { primaryVNPayCheckoutEnabled } from "../../../lib/server/payments/vnpay-google-session";
import { demoPaymentsEnabled } from "../../../lib/demo-payments";
import { localizedMetadata } from "../_lib/preferences";

const metadata: Metadata = {
  title: "Giỏ vé",
  robots: { index: false, follow: false },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function TicketCartPage() {
  const bookingData = await publicBookingProps();
  const today = operatingDate(new Date(bookingData.serverTime));
  const search = resolveBookingSearch(bookingData.catalog, undefined, undefined, today);
  const demo = demoPaymentsEnabled();
  return <CustomerBookingSite {...bookingData} search={search} today={today} cartPage demoPayments={demo}
    qrEnabled={!demo && !!onePayConfig()} vnPayCheckout={primaryVNPayCheckoutEnabled()} />;
}
