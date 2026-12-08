import type { ReactNode } from "react";
import type { PortalPath } from "../../lib/access-control";
import PortalPageLink from "./PortalPageLink";
import PortalShell from "./PortalShell";
import styles from "./PortalRecords.module.css";

export default function PortalRecordPage({ activePath, title, subtitle, backHref = activePath, children, actions }: {
  activePath: PortalPath;
  title: string;
  subtitle?: string;
  backHref?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <PortalShell activePath={activePath} eyebrow="Quản lý vận hành" title={title} subtitle={subtitle}
      headerActions={<div className={styles.actions}><PortalPageLink href={backHref}>← Danh sách</PortalPageLink>{actions}</div>}>
      <div className={styles.content}>{children}</div>
    </PortalShell>
  );
}
