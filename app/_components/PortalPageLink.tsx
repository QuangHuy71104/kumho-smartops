import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./PortalRecords.module.css";

export default function PortalPageLink({ href, children, primary = false, label }: {
  href: string;
  children: ReactNode;
  primary?: boolean;
  label?: string;
}) {
  return <Link href={href} prefetch={false} className={primary ? styles.primary : styles.link} aria-label={label}>{children}</Link>;
}
