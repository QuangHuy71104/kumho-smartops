import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BOOKING_SITE_ORIGIN, bookingBasePath, bookingPath } from "../../../lib/booking-demo-path";
import { listMyTickets } from "../../../lib/customer-orders";
import { readMyTicketData } from "../../../lib/server/db/customer-orders";
import { requestVNPayCustomerTickets } from "../../../lib/server/payments/vnpay-customer-tickets";
import { ONLINE_GOOGLE_SESSION_COOKIE, primaryVNPayCheckoutEnabled } from "../../../lib/server/payments/vnpay-google-session";
import { vnPayConfig } from "../../../lib/server/payments/vnpay";
import { customerLoginHref } from "../../../lib/supabase/customer-return";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import MyTicketList from "../_components/MyTicketList";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = { title: "Vé của tôi", robots: { index: false, follow: false } };

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function MyTicketsPage() {
  const [t, user] = await Promise.all([publicTranslator(), getCurrentAppUser()]);
  if (bookingBasePath && user && (await cookies()).get(ONLINE_GOOGLE_SESSION_COOKIE)?.value === user.id) {
    redirect(new URL("/ve-cua-toi", vnPayConfig()?.origin ?? BOOKING_SITE_ORIGIN).href);
  }

  const [local, online] = await Promise.allSettled([
    user ? readMyTicketData(user.id) : null,
    user && primaryVNPayCheckoutEnabled() ? requestVNPayCustomerTickets(user.id) : null,
  ]);
  const tickets = listMyTickets([
    ...(local.status === "fulfilled" && local.value ? [{ ...local.value, viaVNPaySession: false }] : []),
    ...(online.status === "fulfilled" && online.value ? [{ ...online.value, viaVNPaySession: true }] : []),
  ]);
  const failed = local.status === "rejected" || online.status === "rejected";

  return <>
    <section className={page.masthead}>
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div><h1>{t("Vé của tôi")}</h1><p>{t("Theo dõi thanh toán và mở mã QR lên xe của từng ghế.")}</p></div>
        <Link href="/lich-su-mua-ve" className={page.mastheadAction}>{t("Lịch sử mua vé") + " →"}</Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.boardingList}`}>
      {!user ? <section className={page.panel}>
        <h2>{t("Đăng nhập bằng Google")}</h2>
        <p>{t("Dùng tài khoản Google đã đặt vé để xem các đơn của bạn.")}</p>
        <Link className={styles.primary} href={customerLoginHref("/ve-cua-toi")}>{t("Đăng nhập bằng Google")}</Link>
      </section> : <>
        {failed ? <section className={page.panel}>
          <p role="alert">{t(tickets.length ? "Một số vé chưa tải được. Vui lòng thử lại." : "Chưa tải được vé của bạn. Vui lòng thử lại.")}</p>
          <form action={bookingPath("/ve-cua-toi")} method="get">
            <button type="submit" className={styles.secondary}>{t("Thử lại")}</button>
          </form>
        </section> : null}
        {tickets.length ? <MyTicketList key={user.id} tickets={tickets} /> : !failed ? <section className={page.panel}>
          <h2>{t("Bạn chưa có đơn đặt vé.")}</h2>
          <Link className={styles.primary} href="/dat-ve">{t("Tìm chuyến xe")}</Link>
        </section> : null}
      </>}
    </div>
  </>;
}
