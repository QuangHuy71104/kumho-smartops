import { bookingPath } from "../../../lib/booking-demo-path";
import type { Metadata } from "next";
import { requireStaffPage } from "../../../lib/supabase/server";
import styles from "../Tickets.module.css";
import TicketScanner from "./TicketScanner";
import FunctionSwitcher from "../../_components/FunctionSwitcher";

export const metadata: Metadata = { title: "Quét vé lên xe", robots: { index: false, follow: false } };

export default async function BoardingScanPage() {
  const { role } = await requireStaffPage("trip:scan");
  return <main className={styles.scanPage}>
    {role === "manager" && <FunctionSwitcher scanner />}
    {/* Keep camera permission limited to this document on both entry and exit. */}
    <a className={styles.scanBack} href={bookingPath(role === "driver" ? "/quan-tri/van-hanh" : "/ve-xe/danh-sach")}>← Quản lý vé xe</a>
    <div><h1>Quét vé lên xe</h1><p>Quét QR của từng ghế, kiểm tra chuyến và xác nhận khách lên xe.</p></div>
    <TicketScanner />
  </main>;
}
