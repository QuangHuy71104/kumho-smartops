"use client";

import { bookingPath } from "../../lib/booking-demo-path";
import { useEffect, useRef } from "react";
import { profileInitials } from "../(public)/_lib/account-profile";
import styles from "./PortalShell.module.css";

export default function ManagerAccountMenu({ name, roleLabel }: { name: string; roleLabel: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && menu.current?.open && menu.current.contains(document.activeElement)) {
        event.preventDefault();
        menu.current.open = false;
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <div className={styles.operatorProfile}>
      <details className={styles.operatorMenu} ref={menu}>
        <summary className={styles.operatorTrigger} ref={trigger} aria-label="Tài khoản quản lý">
          <span className={styles.operatorIdentity}><strong>{name}</strong><small>{roleLabel} · KSOps</small></span>
          <span className={styles.operatorAvatar} aria-hidden="true">{profileInitials(name)}</span>
        </summary>
        <div className={styles.operatorDropdown}>
          <small>{roleLabel}</small>
          <button type="button" aria-haspopup="dialog" onClick={() => {
            if (menu.current) menu.current.open = false;
            dialog.current?.showModal();
          }}>Đăng xuất</button>
        </div>
      </details>

      <dialog className={styles.operatorDialog} ref={dialog} aria-labelledby="manager-signout-title"
        aria-describedby="manager-signout-description" onClose={() => trigger.current?.focus()}>
        <h2 id="manager-signout-title">Xác nhận đăng xuất</h2>
        <p id="manager-signout-description">Bạn có muốn đăng xuất và quay về website đặt vé KumhoGo không?</p>
        <form className={styles.operatorDialogActions} action={bookingPath("/auth/admin/signout")} method="post">
          <button type="button" onClick={() => dialog.current?.close()}>Ở lại</button>
          <button type="submit">Đăng xuất</button>
        </form>
      </dialog>
    </div>
  );
}
