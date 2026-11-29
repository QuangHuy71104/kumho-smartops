import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isCustomerAuthConfigured } from "../../../../lib/supabase/config.ts";
import { customerReturn } from "../../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import GoogleMark from "../../_components/GoogleMark";
import styles from "../../public.module.css";

export const metadata: Metadata = { title: "Đăng nhập hành khách", robots: { index: false, follow: false } };

const errorMessages: Record<string, string> = {
  "auth-config": "Đăng nhập Google chưa được cấu hình cho hệ thống này.",
  google: "Không thể mở trang đăng nhập Google. Vui lòng thử lại.",
  callback: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
};

export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const query = await searchParams;
  const next = customerReturn(query.next ?? "/ve-cua-toi");
  const user = await getCurrentAppUser().catch(() => null);
  if (user) redirect(next);
  const configured = isCustomerAuthConfigured();
  const error = query.error && Object.hasOwn(errorMessages, query.error) ? errorMessages[query.error] : null;

  return <div className={`${styles.frame} ${styles.loginFrame}`}>
    <section className={styles.contentPanel}>
      <p className={styles.eyebrow}>Tài khoản hành khách</p>
      <h1>Đăng nhập KumhoGo</h1>
      <p>Dùng tài khoản Google để đặt vé và xem các đơn của bạn.</p>
      {error ? <p className={styles.notice} role="alert">{error}</p> : null}
      {configured ? <a className={styles.secondary} href={`/auth/customer/google?next=${encodeURIComponent(next)}`}><GoogleMark /> Tiếp tục với Google</a> : (
        <p className={styles.notice} role="status">Đăng nhập Google chưa khả dụng.</p>
      )}
      <p><Link className={styles.textLink} href="/quan-tri/dang-nhap">Đăng nhập cổng quản lý →</Link></p>
    </section>
  </div>;
}
