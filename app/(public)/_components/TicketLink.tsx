import Link from "next/link";
import { VNPAY_SESSION_PATH } from "../../../lib/booking-demo-path";
import styles from "../public.module.css";

export default function TicketLink({ href, viaVNPaySession, label, className = styles.secondary, ariaLabel }: {
  href: string; viaVNPaySession?: boolean; label: string; className?: string; ariaLabel?: string;
}) {
  if (!viaVNPaySession) return <Link className={className} href={href} aria-label={ariaLabel}>{label}</Link>;
  return <form action={VNPAY_SESSION_PATH + "?" + new URLSearchParams({ next: href })} method="post">
    <button className={className} type="submit" aria-label={ariaLabel}>{label}</button>
  </form>;
}
