import type { Metadata } from "next";
import { customerFeedbackState } from "../../../../lib/server/db/customer-crm";
import { SURVEY_TOKEN } from "../../../khach-hang/_lib/customer-insights";
import CustomerFeedbackForm from "../CustomerFeedbackForm";
import layout from "../../public.module.css";
import page from "../../secondary.module.css";
import styles from "../Survey.module.css";

export const metadata: Metadata = {
  title: "Khảo sát dịch vụ",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function CustomerSurveyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const status = SURVEY_TOKEN.test(token) ? await customerFeedbackState(token) : "unavailable";

  return (
    <div className={`${layout.frame} ${page.shell} ${styles.shell}`}>
      <section className={`${page.panel} ${styles.panel}`}>
        <h1>Khảo sát dịch vụ KumhoGo</h1>
        {status === "open" ? <CustomerFeedbackForm token={token} />
          : <p>{status === "submitted" ? "Phản hồi đã được ghi nhận. Cảm ơn bạn!" : "Liên kết khảo sát đã hết hiệu lực hoặc không hợp lệ."}</p>}
      </section>
    </div>
  );
}
