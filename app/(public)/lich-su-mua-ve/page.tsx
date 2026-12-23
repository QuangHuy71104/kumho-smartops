import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BOOKING_SITE_ORIGIN, bookingBasePath } from "../../../lib/booking-demo-path";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import CustomerOrders from "../_components/CustomerOrders";
import GoogleMark from "../_components/GoogleMark";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = {
  title: "Lịch sử mua vé",
  description: "Xem các đơn đã đặt bằng tài khoản KumhoGo và theo dõi thanh toán.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/lich-su-mua-ve" },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function TicketHistoryPage() {
  const [t, user] = await Promise.all([publicTranslator(), getCurrentAppUser().catch(() => null)]);
  if (bookingBasePath && user?.isLinkedGoogle) redirect(BOOKING_SITE_ORIGIN + "/lich-su-mua-ve");
  return <>
    <section className={page.masthead} aria-labelledby="history-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div><h1 id="history-title">{t("Lịch sử mua vé")}</h1><p>{t("Xem các đơn đã đặt bằng tài khoản KumhoGo và theo dõi thanh toán.")}</p></div>
        <Link className={page.mastheadAction} href="/dat-ve">{t("Đặt chuyến mới") + " →"}</Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${user ? page.historyShell : page.accountGrid}`}>
      {user ? <CustomerOrders key={user.id} /> : <section className={`${page.panel} ${page.accountPanel}`}>
        <h2>{t("Đăng nhập bằng Google")}</h2>
        <p>{t("Dùng tài khoản Google đã đặt vé để xem các đơn của bạn.")}</p>
        {isCustomerAuthConfigured()
          ? <Link href={customerLoginHref("/lich-su-mua-ve")} className={styles.primary}><span className={page.googleIcon}><GoogleMark /></span>{t("Đăng nhập bằng Google")}</Link>
          : <p className={page.stateBox}>{t("Đăng nhập đang tạm thời không khả dụng.")}</p>}
      </section>}
      {!user ? <aside className={`${page.panel} ${page.sidePanel}`}>
        <h2>{t("Tài khoản")}</h2>
        <Link href="/tai-khoan" className={page.textLink}>{t("Thông tin tài khoản") + " →"}</Link>
        <Link href="/gio-ve" className={page.textLink}>{t("Giỏ vé") + " →"}</Link>
        <Link href="/tra-cuu-ve" className={page.textLink}>{t("Tra cứu vé") + " →"}</Link>
      </aside> : null}
    </div>
  </>;
}
