import { localizedMetadata } from "../_lib/preferences";
import type { Metadata } from "next";
import CustomerBookingSite from "../../dat-ve/CustomerBookingSite";
import { publicTimetableProps } from "../../dat-ve/_lib/public-booking";
import { resolveBookingSearch } from "../../dat-ve/_lib/booking-search";
import { operatingDate } from "../../_lib/operating-time";

const metadata: Metadata = {
  title: "Đặt vé xe",
  description: "Tìm chuyến theo tuyến và ngày khởi hành, xem sơ đồ ghế và giỏ vé KumhoGo.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function CustomerBookingPage({ searchParams }: { searchParams: Promise<{ tuyen?: string | string[]; ngay?: string | string[] }> }) {
  const [bookingData, query] = await Promise.all([publicTimetableProps(), searchParams]);
  const today = operatingDate(new Date(bookingData.serverTime));
  const search = resolveBookingSearch(bookingData.catalog, query.tuyen, query.ngay, today);
  return <CustomerBookingSite {...bookingData} search={search} today={today} />;
}
