import Link from "next/link";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import styles from "./service.module.css";
export default async function Bell({ id, label }: { id: string; label: string }) {
  const count = await getWorkspacePool()
    .query("SELECT count(*)::int AS n FROM public.passenger_alerts WHERE user_id=$1 AND seen_at IS NULL", [id])
    .then((r) => r.rows[0].n)
    .catch(() => 0);
  return (
    <Link className={styles.bell} href="/hanh-trinh" title={label} aria-label={label + " (" + count + ")"}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M6 9a6 6 0 0 1 12 0c0 6 3 7 3 8H3c0-1 3-2 3-8M10 20q2 3 4 0" />
      </svg>
      {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
    </Link>
  );
}
