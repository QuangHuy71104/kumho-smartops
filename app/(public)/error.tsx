"use client";

import Link from "next/link";
import { usePublicLanguage } from "./_components/PublicPreferences";
import { translator } from "./_lib/language";
import styles from "./public.module.css";
import page from "./secondary.module.css";

export default function PassengerError({ retry }: { retry: () => void }) {
  const t = translator(usePublicLanguage());
  return <div className={`${styles.frame} ${page.shell}`}>
    <section className={page.panel} role="alert">
      <h1>{t("Không thể tải trang")}</h1>
      <button type="button" className={styles.primary} onClick={retry}>{t("Thử tải lại")}</button>
      <Link className={styles.textLink} href="/">{t("Trang chủ")}</Link>
    </section>
  </div>;
}
