"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../public.module.css";

const pages = [
  { href: "/", label: "Trang chủ" },
  { href: "/lich-trinh", label: "Lịch trình", aliases: ["/dat-ve"] },
  { href: "/tra-cuu-ve", label: "Tra cứu vé", aliases: ["/ve-cua-toi"] },
  { href: "/tin-tuc", label: "Tin tức" },
  { href: "/hoa-don", label: "Hóa đơn" },
  { href: "/lien-he", label: "Liên hệ", aliases: ["/ho-tro"] },
  { href: "/ve-chung-toi", label: "Về chúng tôi", aliases: ["/gioi-thieu"] },
];

export default function PublicNav() {
  const pathname = usePathname();
  return <nav className={styles.nav} aria-label="Điều hướng KumhoGo">
    <div className={`${styles.frame} ${styles.navLinks}`}>
      {pages.map(({ href, label, aliases }) => {
        const section = pathname.startsWith(`${href}/`) || aliases?.includes(pathname);
        const current = pathname === href ? "page" : section ? "location" : undefined;
        return <Link key={href} href={href} aria-current={current}>{label}</Link>;
      })}
    </div>
  </nav>;
}
