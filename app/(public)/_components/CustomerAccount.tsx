"use client";

import { VNPAY_SESSION_PATH, bookingPath } from "../../../lib/booking-demo-path";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import ProfileAvatar from "./ProfileAvatar";
import styles from "../public.module.css";

export default function CustomerAccount({ name, email, avatarUrl, vnPayCheckout = false }: {
  name: string; email: string; avatarUrl?: string | null; vnPayCheckout?: boolean;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const button = useRef<HTMLElement>(null);
  const t = translator(usePublicLanguage());

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) menu.current?.removeAttribute("open");
    }
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape" && menu.current?.open && menu.current.contains(document.activeElement)) {
        event.preventDefault();
        menu.current.open = false;
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", dismiss);
    };
  }, []);

  function close() {
    menu.current?.removeAttribute("open");
  }

  return <details className={styles.accountMenu} ref={menu}>
    <summary className={styles.accountButton} ref={button} aria-label={t("Tài khoản của {name}", { name })}>
      <ProfileAvatar name={name} src={avatarUrl} size={32} className={styles.accountAvatar} />
      <span className={styles.accountName}>{name}</span>
      <span className={styles.accountCaret} aria-hidden="true" />
    </summary>
    <div className={styles.accountPanel}>
      <div className={styles.accountIdentity}><strong>{name}</strong>{email ? <span>{email}</span> : null}</div>
      <ul>
        <li><Link href="/tai-khoan" onClick={close}><span aria-hidden="true">○</span>{t("Thông tin tài khoản")}</Link></li>
        <li><Link href="/ve-cua-toi" onClick={close}><span aria-hidden="true">▧</span>{t("Vé của tôi")}</Link></li>
        <li><Link href="/lich-su-mua-ve" onClick={close}><span aria-hidden="true">◷</span>{t("Lịch sử mua vé")}</Link></li>
        <li><Link href="/hoa-don" onClick={close}><span aria-hidden="true">▤</span>{t("Hóa đơn")}</Link></li>
      </ul>
      {vnPayCheckout ? <form action={`${VNPAY_SESSION_PATH}?next=/ve-cua-toi`} method="post">
        <button type="submit"><span aria-hidden="true">▧</span>{t("Vé thanh toán VNPay")}</button>
      </form> : null}
      <form action={bookingPath("/auth/customer/signout")} method="post">
        <button type="submit"><span aria-hidden="true">↪</span>{t("Đăng xuất")}</button>
      </form>
    </div>
  </details>;
}
