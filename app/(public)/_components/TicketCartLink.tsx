"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTicketCart } from "../../dat-ve/_lib/use-ticket-cart";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "../public.module.css";

export default function TicketCartLink() {
  const t = translator(usePublicLanguage());
  const pathname = usePathname();
  const { count } = useTicketCart();
  return <Link href="/gio-ve" className={styles.cartLink} aria-current={pathname === "/gio-ve" ? "page" : undefined} title={t("Giỏ vé")} aria-label={count ? t("Giỏ vé, {count} chỗ", { count }) : t("Giỏ vé")}>
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 4h2l2.5 11h11l2-8H6" /><circle cx="9" cy="19" r="1" /><circle cx="17" cy="19" r="1" />
    </svg>
    {count ? <span aria-hidden="true">{count}</span> : null}
  </Link>;
}
