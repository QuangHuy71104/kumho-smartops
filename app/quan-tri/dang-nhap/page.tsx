import { bookingPath } from "../../../lib/booking-demo-path";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { isStaffRole } from "../../../lib/staff-access";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import styles from "./login.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Đăng nhập quản lý", robots: { index: false, follow: false } };

const errorMessages: Record<string, string> = {
  "auth-config": "Supabase Auth chưa được cấu hình cho môi trường này.",
  credentials: "Email hoặc mật khẩu không chính xác.",
  forbidden: "Tài khoản này chưa được cấp quyền truy cập KSOps.",
};

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getCurrentAppUser();
  if (isStaffRole(user?.role)) redirect("/quan-tri");
  const query = await searchParams;
  const configured = isCustomerAuthConfigured();
  const error = query.error ? errorMessages[query.error] : null;

  return (
    <main className={styles.page}>
      <a className={styles.back} href={bookingPath("/dat-ve")}>← Sang website đặt vé</a>
      <section className={styles.adminCard}>
        <div className={styles.adminBrand}><span>KS</span><div><strong>KSOps</strong><small>Transport Control</small></div></div>
        <div className={styles.intro}><h1>Đăng nhập quản lý</h1><p>Dùng tài khoản được nhà xe cấp để quản lý vé và vận hành chuyến xe.</p></div>
        {error ? <p className={styles.alert}>{error}</p> : null}
        <form className={styles.form} action={bookingPath("/auth/admin/login")} method="post">
          <label>Email nhân viên<input type="email" name="email" autoComplete="username" placeholder="Email được nhà xe cấp" required /></label>
          <label>Mật khẩu<input type="password" name="password" autoComplete="current-password" minLength={8} placeholder="Nhập mật khẩu" required /></label>
          <button type="submit" disabled={!configured}>Đăng nhập trang quản lý</button>
        </form>
        {!configured ? <p className={styles.setupNote}>Cần thêm khóa Supabase Publishable vào môi trường trước khi đăng nhập.</p> : null}
      </section>
    </main>
  );
}
