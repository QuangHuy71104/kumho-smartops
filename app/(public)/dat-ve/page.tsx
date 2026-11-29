import type { Metadata } from "next";
import CustomerBookingSite from "../../dat-ve/CustomerBookingSite";
import { publicBookingProps } from "../../dat-ve/_lib/public-booking";

export const metadata: Metadata = {
  title: "Đặt vé xe",
  description: "Tìm chuyến theo tuyến và ngày khởi hành, xem sơ đồ ghế và giỏ vé KumhoGo.",
};

export default async function CustomerBookingPage() {
  return <CustomerBookingSite {...await publicBookingProps()} />;
}
