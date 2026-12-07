import { localizedMetadata, publicTranslator } from "../../_lib/preferences";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { bookingPath } from "../../../../lib/booking-demo-path";
import { demoPaymentsEnabled } from "../../../../lib/demo-payments";
import { isCustomerAuthConfigured } from "../../../../lib/supabase/config.ts";
import { customerReturn } from "../../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import GoogleMark from "../../_components/GoogleMark";
import styles from "../../public.module.css";
import page from "../../secondary.module.css";

const metadata: Metadata = { title: "Đăng nhập hành khách", robots: { index: false, follow: false } };

export function generateMetadata() {
  return localizedMetadata(metadata);
}

const errorMessages: Record<string, string> = {
  "auth-config": "Đăng nhập Google chưa được cấu hình cho hệ thống này.",
  google: "Không thể mở trang đăng nhập Google. Vui lòng thử lại.",
  callback: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
};

export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const t = await publicTranslator();
  const query = await searchParams;
  const next = customerReturn(query.next ?? "/lich-su-mua-ve");
  const user = await getCurrentAppUser().catch(() => null);
  if (user) redirect(next);
  const configured = isCustomerAuthConfigured();
  const demo = demoPaymentsEnabled();
  const error = query.error && Object.hasOwn(errorMessages, query.error)
    ? demo ? "Không thể mở phiên khách. Vui lòng thử lại." : errorMessages[query.error] : null;

  return <div className={`${styles.frame} ${page.loginFrame}`}>
    <Link href={next} className={page.textLink}><span aria-hidden="true">←</span>{" " + t("Quay lại")}</Link>
    <section className={page.loginCard} aria-labelledby="login-title">
      <div className={page.loginIntro}>
        <h1 id="login-title">{t("Đăng nhập KumhoGo")}</h1>
        <p>{t("Đặt vé, xem lịch sử hành trình và nhận hỗ trợ từ một tài khoản hành khách.")}</p>
      </div>
      <div className={page.loginOptions}>
        <p>{t(demo ? "Dùng phiên khách để đặt vé và xem vé của bạn." : "Dùng tài khoản Google của bạn để tiếp tục.")}</p>
        {error ? <p className={page.stateBox} role="alert">{t(error)}</p> : null}
        {demo ? <form method="post" action={bookingPath(`/auth/customer/demo?next=${encodeURIComponent(next)}`)}>
          <button type="submit" className={styles.primary}>{t("Tiếp tục với tư cách khách")}</button>
        </form> : configured ? <a className={`${styles.secondary} ${page.googleButton}`} href={`/auth/customer/google?next=${encodeURIComponent(next)}`}><GoogleMark />{" " + t("Tiếp tục với Google")}</a> : (
          <p className={page.stateBox} role="status">{t("Đăng nhập Google chưa khả dụng.")}</p>
        )}
        <Link className={page.textLink} href="/quan-tri/dang-nhap">{t("Đăng nhập cổng quản lý") + " "}<span aria-hidden="true">→</span></Link>
      </div>
    </section>
  </div>;
}
