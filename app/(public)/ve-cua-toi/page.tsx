import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import CustomerOrders from "../_components/CustomerOrders";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";

export const metadata: Metadata = { title: "Vé của tôi", robots: { index: false, follow: false } };

export default async function CustomerOrdersPage() {
  const user = await getCurrentAppUser().catch(() => null);
  return <div className={styles.frame}>
    <section className={styles.pageIntro}>
      <p className={styles.eyebrow}>Tài khoản hành khách</p>
      <h1>Vé của tôi</h1>
      <p>Xem mã đơn, hành trình, số ghế và trạng thái vé đã đặt trên KumhoGo.</p>
    </section>
    {user ? <CustomerOrders key={user.id} /> : <section className={styles.contentPanel}>
      <h2>Đăng nhập để xem vé</h2>
      <p>Dùng tài khoản Google bạn đã dùng khi đặt vé.</p>
      <Link href={customerLoginHref("/ve-cua-toi")} className={styles.secondary}><GoogleMark /> Đăng nhập bằng Google</Link>
    </section>}
  </div>;
}
