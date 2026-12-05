import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { readPassengerProfile } from "../../../lib/server/db/passenger-profile.ts";
import { operatingDate } from "../../_lib/operating-time.ts";
import { translator } from "../_lib/language";
import { publicPreferences } from "../_lib/preferences";
import page from "../secondary.module.css";
import styles from "../public.module.css";
import PassengerProfileForm from "./PassengerProfileForm";
import profileStyles from "./profile.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await publicPreferences()).language);
  return { title: t("Thông tin tài khoản"), robots: { index: false, follow: false } };
}

export default async function AccountPage() {
  const [user, { language }] = await Promise.all([getCurrentAppUser().catch(() => null), publicPreferences()]);
  if (!user) redirect(customerLoginHref("/tai-khoan"));
  const t = translator(language);
  const profile = await readPassengerProfile(user.id, user.displayName).catch(() => null);
  return <>
    <section className={page.masthead} aria-labelledby="profile-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div>
          <h1 id="profile-title">{t("Thông tin tài khoản")}</h1>
          <p>{t("Cập nhật thông tin liên hệ và ảnh đại diện của bạn.")}</p>
        </div>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell}`}>
      {profile ? <PassengerProfileForm profile={profile} email={user.email} today={operatingDate()} />
        : <p className={page.stateBox} role="alert">{t("Không thể tải hồ sơ. Vui lòng tải lại trang.")}</p>}
      <nav className={profileStyles.serviceLinks} aria-label={t("Dịch vụ tài khoản")}>
        <Link className={page.textLink} href="/lich-su-mua-ve">{t("Lịch sử mua vé")} <span aria-hidden="true">→</span></Link>
        <Link className={page.textLink} href="/hoa-don">{t("Yêu cầu hóa đơn")} <span aria-hidden="true">→</span></Link>
      </nav>
    </div>
  </>;
}
