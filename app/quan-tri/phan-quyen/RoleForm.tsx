"use client";

import { useState } from "react";
import { STAFF_ROLES, roleLabels, type AppUserRole } from "../../../lib/staff-access";
import styles from "./roles.module.css";

export default function RoleForm({ id, email, current, save }: {
  id: string; email: string; current: AppUserRole; save: (fields: FormData) => Promise<void>;
}) {
  const [next, setNext] = useState(current);
  return <form action={save} className={styles.form} onSubmit={(event) => {
    const message = next === "customer" ? `Thu hồi quyền truy cập KSOps của ${email}?`
      : `Cấp vai trò “${roleLabels[next]}” cho ${email}?` + (next === "manager" ? " Tài khoản này sẽ có toàn quyền, kể cả cấp quyền cho người khác." : "");
    if (!window.confirm(message)) event.preventDefault();
  }}>
    <input type="hidden" name="target" value={id} />
    <input type="hidden" name="email" value={email} />
    <input type="hidden" name="previous" value={current} />
    <select aria-label={`Vai trò của ${email}`} name="next" value={next} onChange={(event) => setNext(event.target.value as AppUserRole)}>
      <option value="customer">{roleLabels.customer}</option>
      {STAFF_ROLES.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
    </select>
    <button disabled={next === current} type="submit">{next === "customer" && current !== "customer" ? "Thu hồi" : "Lưu quyền"}</button>
  </form>;
}
