import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { translator } from "../_lib/language";
import { publicPreferences } from "../_lib/preferences";
import page from "../secondary.module.css";
import styles from "../public.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await publicPreferences()).language);
  return { title: t("Thông tin tài khoản"), robots: { index: false, follow: false } };
}

export default async function AccountPage() {
  const [user, { language }] = await Promise.all([getCurrentAppUser().catch(() => null), publicPreferences()]);
  if (!user) redirect(customerLoginHref("/tai-khoan"));
  const t = translator(language);
  return <>
    <section className={page.masthead}>
      <div className={`${styles.frame} ${page.mastheadInner}`}><h1>{t("Thông tin tài khoản")}</h1></div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.accountGrid}`}>
      <section className={page.panel} aria-label={t("Hồ sơ của bạn")}>
        <h2>{t("Hồ sơ của bạn")}</h2>
        <dl className={page.contactList}>
          <div><dt>{t("Họ và tên")}</dt><dd>{user.displayName}</dd></div>
          <div><dt>Email</dt><dd>{user.email || "—"}</dd></div>
        </dl>
      </section>
      <aside className={`${page.panel} ${page.sidePanel}`} aria-label={t("Dịch vụ tài khoản")}>
        <Link className={page.textLink} href="/tra-cuu-ve">{t("Lịch sử mua vé")} <span aria-hidden="true">→</span></Link>
        <Link className={page.textLink} href="/hoa-don">{t("Yêu cầu hóa đơn")} <span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </>;
}
