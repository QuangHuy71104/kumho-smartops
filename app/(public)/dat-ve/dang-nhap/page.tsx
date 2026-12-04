import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isCustomerAuthConfigured } from "../../../../lib/supabase/config.ts";
import { customerReturn } from "../../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import GoogleMark from "../../_components/GoogleMark";
import styles from "../../public.module.css";
import page from "../../secondary.module.css";

export const metadata: Metadata = { title: "Đăng nhập hành khách", robots: { index: false, follow: false } };

const errorMessages: Record<string, string> = {
  "auth-config": "Đăng nhập Google chưa được cấu hình cho hệ thống này.",
  google: "Không thể mở trang đăng nhập Google. Vui lòng thử lại.",
  callback: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
};

export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const query = await searchParams;
  const next = customerReturn(query.next ?? "/tra-cuu-ve");
  const user = await getCurrentAppUser().catch(() => null);
  if (user) redirect(next);
  const configured = isCustomerAuthConfigured();
  const error = query.error && Object.hasOwn(errorMessages, query.error) ? errorMessages[query.error] : null;

  return <div className={`${styles.frame} ${page.loginFrame}`}>
    <Link href={next} className={page.textLink}><span aria-hidden="true">←</span> Quay lại</Link>
    <section className={page.loginCard} aria-labelledby="login-title">
      <div className={page.loginIntro}>
        <h1 id="login-title">Đăng nhập KumhoGo</h1>
        <p>Đặt vé, xem lịch sử hành trình và nhận hỗ trợ từ một tài khoản hành khách.</p>
      </div>
      <div className={page.loginOptions}>
        <p>Dùng tài khoản Google của bạn để tiếp tục.</p>
        {error ? <p className={page.stateBox} role="alert">{error}</p> : null}
        {configured ? <a className={`${styles.secondary} ${page.googleButton}`} href={`/auth/customer/google?next=${encodeURIComponent(next)}`}><GoogleMark /> Tiếp tục với Google</a> : (
          <p className={page.stateBox} role="status">Đăng nhập Google chưa khả dụng.</p>
        )}
        <Link className={page.textLink} href="/quan-tri/dang-nhap">Đăng nhập cổng quản lý <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  </div>;
}
