import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../content/kumho-samco";
import { getCurrentAppUser } from "../../lib/supabase/server.ts";
import PublicNav from "./_components/PublicNav";
import GoogleMark from "./_components/GoogleMark";
import styles from "./public.module.css";

export const metadata: Metadata = {
  icons: { icon: { url: "/kumhogo-mark.png", type: "image/png", sizes: "96x96" } },
};

function BrandLink({ footer = false }: { footer?: boolean }) {
  return <Link className={`${styles.brand}${footer ? ` ${styles.footerBrand}` : ""}`} href="/" aria-label="KumhoGo – Trang chủ">
    <Image className={styles.brandMark} src="/kumhogo-mark.png" alt="" width={42} height={42} unoptimized />
    <span className={styles.brandName}>Kumho<span>Go</span></span>
  </Link>;
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentAppUser().catch(() => null);
  return <div className={styles.site}>
    <a className={styles.skipLink} href="#noi-dung">Đến nội dung chính</a>
    <header className={styles.header}>
      <div className={styles.headerFrame}>
        <BrandLink />
        <PublicNav />
        {user ? <form action="/auth/customer/signout" method="post">
          <button className={styles.signIn} type="submit">Đăng xuất</button>
        </form> : <Link className={styles.signIn} href="/dat-ve/dang-nhap"><GoogleMark /> Đăng nhập</Link>}
      </div>
    </header>
    <main className={styles.main} id="noi-dung" tabIndex={-1}>{children}</main>
    <footer className={styles.footer}>
      <div className={styles.footerFrame}>
        <div><BrandLink footer /><p>{kumhoSamco.name}</p><p>{kumhoSamco.address}</p></div>
        <div><strong>Hành khách</strong><Link href="/dat-ve">Đặt vé</Link><Link href="/ve-cua-toi">Vé của tôi</Link><Link href="/ho-tro">Hỗ trợ</Link></div>
        <div><strong>Tổng đài đặt vé</strong><a className={styles.footerPhone} href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a><Link href="/gioi-thieu">Giới thiệu</Link><Link href="/quan-tri/dang-nhap">Cổng quản lý</Link></div>
      </div>
    </footer>
  </div>;
}
