import type { Metadata } from "next";
import CustomerBookingSite from "./CustomerBookingSite";
import { publicBookingProps } from "./_lib/public-booking";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "KumhoGo — Đặt vé xe khách",
  description: "Tra cứu chuyến xe, chọn ghế và đặt vé KumhoGo nhanh chóng, an toàn.",
};

export default async function CustomerBookingPage() {
  return <CustomerBookingSite {...await publicBookingProps()} />;
}
