import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import CustomerOrders from "../_components/CustomerOrders";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export const metadata: Metadata = { title: "Vé của tôi", robots: { index: false, follow: false } };

export default async function CustomerOrdersPage() {
  const user = await getCurrentAppUser().catch(() => null);
  return <>
    <section className={page.masthead} aria-labelledby="orders-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div>
          <h1 id="orders-title">Vé của tôi</h1>
          <p>Theo dõi giờ đi, số ghế và trạng thái đơn của bạn.</p>
        </div>
        <Link className={page.mastheadAction} href="/dat-ve">Đặt chuyến mới <span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell}`}>
      <div className={page.accountGrid}>
        {user ? <CustomerOrders key={user.id} /> : <section className={`${page.panel} ${page.accountPanel}`} aria-labelledby="sign-in-heading">
          <h2 id="sign-in-heading">Đăng nhập để xem vé</h2>
          <p>Dùng tài khoản Google đã đặt vé để mở lịch sử đơn.</p>
          <Link href={customerLoginHref("/ve-cua-toi")} className={styles.primary}><span className={page.googleIcon}><GoogleMark /></span> Đăng nhập bằng Google</Link>
        </section>}
        <aside className={`${page.panel} ${page.sidePanel}`} aria-labelledby="ticket-help-heading">
          <h2 id="ticket-help-heading">Cần hỗ trợ về vé?</h2>
          <p>Cung cấp mã đơn để bộ phận hỗ trợ tra cứu nhanh hơn.</p>
          <Link href="/ho-tro" className={page.textLink}>Liên hệ hỗ trợ <span aria-hidden="true">→</span></Link>
        </aside>
      </div>
    </div>
  </>;
}
