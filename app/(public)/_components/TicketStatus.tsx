import type { TICKET_STATUSES } from "../../../lib/customer-orders";
import type { translator } from "../_lib/language";
import styles from "../secondary.module.css";

export default function TicketStatus({ status, t }: { status: typeof TICKET_STATUSES[number]; t: ReturnType<typeof translator> }) {
  return <span className={styles.orderStatus} data-status={status}>{t(status)}</span>;
}
