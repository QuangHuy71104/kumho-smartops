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
  return <div className={`${styles.frame} ${page.shell}`}>
    <section className={page.intro}>
      <h1>Vé của tôi</h1>
      <p>Theo dõi hành trình, số ghế và trạng thái đơn đã đặt trên KumhoGo.</p>
    </section>
    <div className={page.accountGrid}>
      {user ? <CustomerOrders key={user.id} /> : <section className={page.panel} aria-labelledby="sign-in-heading">
        <h2 id="sign-in-heading">Đăng nhập để xem vé</h2>
        <p>Sử dụng đúng tài khoản Google đã dùng khi đặt vé để mở lịch sử đơn.</p>
        <div className={page.actions}>
          <Link href={customerLoginHref("/ve-cua-toi")} className={styles.primary}><span className={page.googleIcon}><GoogleMark /></span> Đăng nhập bằng Google</Link>
          <Link href="/dat-ve" className={styles.secondary}>Tìm chuyến xe</Link>
        </div>
      </section>}
      <aside className={`${page.panel} ${page.sidePanel}`} aria-labelledby="ticket-help-heading">
        <h2 id="ticket-help-heading">Cần hỗ trợ về vé?</h2>
        <p>Nếu đã có mã đơn, hãy cung cấp mã để bộ phận quản lý tra cứu nhanh hơn.</p>
        <Link href="/ho-tro" className={page.textLink}>Xem cách liên hệ <span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </div>;
}
