import { notFound } from "next/navigation";
import { demoPaymentsEnabled } from "../../../lib/demo-payments";
import { DemoPaymentPhone } from "../_components/DemoPayment";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export function generateMetadata() {
  return localizedMetadata({ title: "Thanh toán thử", robots: { index: false, follow: false } });
}

export default async function DemoPaymentPage() {
  if (!demoPaymentsEnabled()) notFound();
  const t = await publicTranslator();
  return <>
    <section className={page.masthead}><div className={`${styles.frame} ${page.mastheadInner}`}><h1>{t("Thanh toán thử")}</h1></div></section>
    <div className={`${styles.frame} ${page.shell} ${page.boardingList}`}><DemoPaymentPhone /></div>
  </>;
}
