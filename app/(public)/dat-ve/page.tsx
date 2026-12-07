import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import { BOOKING_DEMO_PATH } from "../../../lib/booking-demo-path";
import { demoPaymentsEnabled } from "../../../lib/demo-payments";
import CustomerBookingSite from "../../dat-ve/CustomerBookingSite";
import { publicBookingProps } from "../../dat-ve/_lib/public-booking";
import { resolveBookingSearch } from "../../dat-ve/_lib/booking-search";
import { operatingDate } from "../../_lib/operating-time";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = {
  title: "Đặt vé xe",
  description: "Tìm chuyến theo tuyến và ngày khởi hành, xem sơ đồ ghế và giỏ vé KumhoGo.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function CustomerBookingPage({ searchParams }: { searchParams: Promise<{ tuyen?: string | string[]; ngay?: string | string[] }> }) {
  const [bookingData, query, t] = await Promise.all([publicBookingProps(), searchParams, publicTranslator()]);
  const today = operatingDate(new Date(bookingData.serverTime));
  const search = resolveBookingSearch(bookingData.catalog, query.tuyen, query.ngay, today);
  return <>
    {!demoPaymentsEnabled() ? <div className={`${styles.frame} ${page.demoEntry}`}>
      <a className={styles.secondary} href={`${BOOKING_DEMO_PATH}/dat-ve`}>{t("Đặt vé thử")}</a>
      <span>{t("Thử chọn ghế và quét QR, không thu tiền thật.")}</span>
    </div> : null}
    <CustomerBookingSite {...bookingData} search={search} today={today} />
  </>;
}
