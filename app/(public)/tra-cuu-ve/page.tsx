import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Link from "next/link";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import CustomerOrders from "../_components/CustomerOrders";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = {
  title: "Tra cứu vé xe",
  description: "Xem lịch sử đặt vé, tìm theo mã đơn và kiểm tra trạng thái chuyến trên KumhoGo.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/tra-cuu-ve" },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function TicketLookupPage() {
  const t = await publicTranslator();
  const user = await getCurrentAppUser().catch(() => null);
  return <>
    <section className={page.masthead} aria-labelledby="orders-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div>
          <h1 id="orders-title">{t("Tra cứu vé")}</h1>
          <p>{t("Tìm theo mã đơn để xem giờ khởi hành, chỗ đã chọn và trạng thái đặt vé.")}</p>
        </div>
        <Link className={page.mastheadAction} href="/dat-ve">{t("Đặt chuyến mới") + " "}<span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.accountGrid}`}>
      {user ? <CustomerOrders key={user.id} /> : <section className={`${page.panel} ${page.accountPanel}`} aria-labelledby="sign-in-heading">
        <h2 id="sign-in-heading">{t("Xem vé đã đặt")}</h2>
        <p>{t("Dùng tài khoản Google đã đặt vé để xem lịch sử chuyến đi và tra cứu mã đơn của bạn.")}</p>
        {isCustomerAuthConfigured()
          ? <Link href={customerLoginHref("/tra-cuu-ve")} className={styles.primary}><span className={page.googleIcon}><GoogleMark /></span>{" " + t("Đăng nhập bằng Google")}</Link>
          : <p className={page.stateBox}>{t("Đăng nhập đang tạm thời không khả dụng. Bạn có thể liên hệ tổng đài để hỏi về vé đã đặt.")}</p>}
      </section>}
      <aside className={`${page.panel} ${page.sidePanel}`} aria-labelledby="ticket-help-heading">
        <h2 id="ticket-help-heading">{t("Cần hỗ trợ về vé?")}</h2>
        <p>{t("Chuẩn bị mã đơn hoặc ngày đi và điểm đón khi liên hệ. Nhân viên có thể dùng thông tin đó để xác định chuyến của bạn.")}</p>
        <Link href="/lien-he#request-heading" className={page.textLink}>{t("Liên hệ hỗ trợ") + " "}<span aria-hidden="true">→</span></Link>
        <Link href="/hoa-don" className={page.textLink}>{t("Yêu cầu hóa đơn") + " "}<span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </>;
}
