"use client";

import { bookingPath } from "../../lib/booking-demo-path";
import { useEffect, useRef } from "react";
import { profileInitials } from "../(public)/_lib/account-profile";
import styles from "./PortalShell.module.css";

export default function ManagerAccountMenu({ name, roleLabel, canSwitch, practice }: { name: string; roleLabel: string; canSwitch: boolean; practice: boolean }) {
  const blocked = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!practice) return;
    function preventWrites(event: SubmitEvent) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || form.method === "get" || form.method === "dialog") return;
      if ([bookingPath("/api/manager/practice"), bookingPath("/auth/admin/signout")].includes(form.getAttribute("action") ?? "")) return;
      event.preventDefault();
      event.stopPropagation();
      blocked.current?.showModal();
    }
    document.addEventListener("submit", preventWrites, true);
    return () => document.removeEventListener("submit", preventWrites, true);
  }, [practice]);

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
          <span className={styles.operatorIdentity}><strong>{name}</strong><small>{roleLabel} · {practice ? "Thực hành" : "KSOps"}</small></span>
          <span className={styles.operatorAvatar} aria-hidden="true">{profileInitials(name)}</span>
        </summary>
        <div className={styles.operatorDropdown}>
          <small>{roleLabel}</small>
          {canSwitch && (
            <form action={bookingPath("/api/manager/practice")} method="post">
              <button type="submit" name="mode" value={practice ? "off" : "view"}>
                {practice ? "Trở về vận hành" : "Mở không gian thực hành"}
              </button>
            </form>
          )}
          <button type="button" aria-haspopup="dialog" onClick={() => {
            if (menu.current) menu.current.open = false;
            dialog.current?.showModal();
          }}>Đăng xuất</button>
        </div>
      </details>

      {practice && <dialog className={styles.operatorDialog} ref={blocked} aria-label="Thao tác trong không gian thực hành">
        <h2>Không gian thực hành</h2>
        <p>Bạn có thể đổi tài xế tại Vận hành chuyến, tra cứu dữ liệu và tải báo cáo. Để cập nhật hồ sơ vận hành, chọn Trở về vận hành trong menu tài khoản.</p>
        <div className={styles.operatorDialogActions}>
          <button type="button" onClick={() => blocked.current?.close()}>Đã hiểu</button>
        </div>
      </dialog>}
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
