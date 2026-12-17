import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../content/kumho-samco";
import { bookingBasePath, bookingPath } from "../../lib/booking-demo-path";
import { demoPaymentsEnabled } from "../../lib/demo-payments";
import { getCurrentAppUser } from "../../lib/supabase/server.ts";
import { readPassengerProfile } from "../../lib/server/db/passenger-profile.ts";
import PublicNav from "./_components/PublicNav";
import GoogleMark from "./_components/GoogleMark";
import CustomerAccount from "./_components/CustomerAccount";
import Bell from "./hanh-trinh/Bell";
import TicketCartLink from "./_components/TicketCartLink";
import BipChat from "./_components/BipChat";
import { PreferenceControls, PublicAppearance } from "./_components/PublicPreferences";
import { translator, type PublicLanguage } from "./_lib/language";
import { publicPreferences } from "./_lib/preferences";
import styles from "./public.module.css";

export const metadata: Metadata = {
  icons: { icon: { url: "/kumhogo-mark.png", type: "image/png", sizes: "96x96" } },
};

function BrandLink({ language, footer = false }: { language: PublicLanguage; footer?: boolean }) {
  return <Link className={`${styles.brand}${footer ? ` ${styles.footerBrand}` : ""}`} href="/" aria-label={translator(language)("KumhoGo – Trang chủ")}>
    <Image className={styles.brandMark} src={bookingPath("/kumhogo-mark.png")} alt="" width={42} height={42} unoptimized />
    <span className={styles.brandName}>Kumho<span>Go</span></span>
  </Link>;
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [user, { language, theme }] = await Promise.all([getCurrentAppUser().catch(() => null), publicPreferences()]);
  const profile = user ? await readPassengerProfile(user.id, user.displayName).catch(() => null) : null;
  const t = translator(language);
  const demo = demoPaymentsEnabled();
  return <PublicAppearance language={language} initialTheme={theme}>
    <a className={styles.skipLink} href="#noi-dung">{t("Đến nội dung chính")}</a>
    <header className={styles.header}>
      <div className={styles.headerFrame}>
        <BrandLink language={language} />
        <div className={styles.headerActions}>
          <a className={styles.headerPhone} href={kumhoSamco.bookingLine.href}>{t("Tổng đài")} <strong>{kumhoSamco.bookingLine.label}</strong></a>
          <PreferenceControls />
          {user && !bookingBasePath && <Bell id={user.id} label={language==="en"?"My journeys and alerts":"Hành trình và thông báo"}/>}
          <TicketCartLink />
          {user ? <CustomerAccount name={profile?.name ?? user.displayName} email={user.email} avatarUrl={profile?.avatarUrl} />
            : <Link className={styles.signIn} href="/dat-ve/dang-nhap" aria-label={t(demo ? "Tiếp tục với tư cách khách" : "Đăng nhập")} title={t(demo ? "Tiếp tục với tư cách khách" : "Đăng nhập")}>
              {demo ? <><span aria-hidden="true">↗</span><span className={styles.authLabel}>{t("Tiếp tục với tư cách khách")}</span></> : <><GoogleMark /><span className={styles.authLabel}>{t("Đăng nhập")}</span></>}
            </Link>}
          <Link className={`${styles.primary} ${styles.headerBook}`} href="/dat-ve">{t("Đặt vé")}</Link>
        </div>
      </div>
      <PublicNav />
    </header>
    {demo ? <p className={styles.demoNotice}><span>{t("Không thu tiền thật.")}</span>{bookingBasePath ? <>{" "}<a href="/dat-ve">{t("Về đặt vé chính")}</a></> : null}</p> : null}
    <main className={styles.main} id="noi-dung" tabIndex={-1}>{children}</main>
    <footer className={styles.footer}>
      <div className={styles.footerFrame}>
        <div><BrandLink language={language} footer /><p>{t(kumhoSamco.name)}</p><p>{t(kumhoSamco.address)}</p></div>
        <div><strong>{t("Hành khách")}</strong><Link href="/lich-trinh">{t("Lịch trình")}</Link><Link href="/dat-ve">{t("Đặt vé")}</Link><Link href="/gio-ve">{t("Giỏ vé")}</Link><Link href="/tra-cuu-ve">{t("Tra cứu vé")}</Link>{!bookingBasePath && <Link href="/van-don">{language==="en"?"Parcel tracking":"Tra cứu vận đơn"}</Link>}<Link href="/hoa-don">{t("Hóa đơn")}</Link></div>
        <div><strong>Kumho Samco</strong><Link href="/tin-tuc">{t("Tin tức")}</Link><Link href="/lien-he">{t("Liên hệ")}</Link><Link href="/ve-chung-toi">{t("Về chúng tôi")}</Link><Link href="/quan-tri/dang-nhap">{t("Cổng quản lý")}</Link></div>
        <div><strong>{t("Tổng đài đặt vé")}</strong><a className={styles.footerPhone} href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a><a href={`mailto:${kumhoSamco.email}`}>{kumhoSamco.email}</a></div>
      </div>
    </footer>
    <BipChat />
  </PublicAppearance>;
}
