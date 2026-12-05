"use client";

import { usePublicLanguage } from "./_components/PublicPreferences";
import { translator } from "./_lib/language";
import styles from "./public.module.css";
import page from "./secondary.module.css";

export default function PassengerLoading() {
  const t = translator(usePublicLanguage());
  return <div className={`${styles.frame} ${page.shell}`} role="status" aria-busy="true">
    <p className={page.stateBox}>{t("Đang tải…")}</p>
  </div>;
}
