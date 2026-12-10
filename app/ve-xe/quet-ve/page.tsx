import { bookingPath } from "../../../lib/booking-demo-path";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import styles from "../Tickets.module.css";
import TicketScanner from "./TicketScanner";

export const metadata: Metadata = { title: "Quét vé lên xe", robots: { index: false, follow: false } };

export default async function BoardingScanPage() {
  const user = await getCurrentAppUser();
  if (user?.role !== "manager") redirect("/quan-tri/dang-nhap");
  return <main className={styles.scanPage}>
    {/* Keep camera permission limited to this document on both entry and exit. */}
    <a className={styles.scanBack} href={bookingPath("/ve-xe")}>← Quản lý vé xe</a>
    <div><h1>Quét vé lên xe</h1><p>Quét QR của từng ghế, kiểm tra chuyến và xác nhận khách lên xe.</p></div>
    <TicketScanner />
  </main>;
}
