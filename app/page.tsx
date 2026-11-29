import type { Metadata } from "next";
import CustomerBookingSite from "./dat-ve/CustomerBookingSite";
import { publicBookingProps } from "./dat-ve/_lib/public-booking";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "KumhoGo — Đặt vé xe khách",
  description: "Tra cứu chuyến xe, chọn ghế và gửi yêu cầu hỗ trợ đặt vé.",
};

export default async function HomePage() {
  return <CustomerBookingSite {...await publicBookingProps()} />;
}
