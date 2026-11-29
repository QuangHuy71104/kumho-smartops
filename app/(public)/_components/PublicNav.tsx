"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../public.module.css";

const pages = [
  { href: "/", label: "Trang chủ" },
  { href: "/dat-ve", label: "Đặt vé" },
  { href: "/ve-cua-toi", label: "Vé của tôi" },
  { href: "/ho-tro", label: "Hỗ trợ" },
  { href: "/gioi-thieu", label: "Giới thiệu" },
];

export default function PublicNav() {
  const pathname = usePathname();
  return <nav className={styles.nav} aria-label="Điều hướng KumhoGo">
    {pages.map(({ href, label }) => (
      <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
    ))}
  </nav>;
}
