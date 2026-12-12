import { createHash } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { bookingPath } from "../../../../lib/booking-demo-path";
import { SUPPORT_TRACKING_CODE, supportStatus, supportTopicLabel } from "../../../../lib/support-request";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import { publicTranslator } from "../../_lib/preferences";
import layout from "../../public.module.css";
import page from "../../secondary.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Theo dõi yêu cầu hỗ trợ",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type SupportCase = {
  id: string;
  topic: string;
  started_at: Date | null;
  resolved_at: Date | null;
  reply: string | null;
};

export default async function TrackSupportPage({ searchParams }: { searchParams: Promise<{ ma?: string | string[] }> }) {
  const [{ ma }, t, user] = await Promise.all([searchParams, publicTranslator(), getCurrentAppUser()]);
  const code = typeof ma === "string" ? ma.trim().toLowerCase() : "";
  const digest = SUPPORT_TRACKING_CODE.test(code) ? createHash("sha256").update(code).digest("hex") : null;
  const cases = digest || (user && ma === undefined) ? (await getWorkspacePool().query<SupportCase>(
    `SELECT id, topic, started_at, resolved_at, reply
       FROM public.customer_support_requests
      WHERE ($1::text IS NOT NULL AND tracking_digest = $1 AND (auth_user_id IS NULL OR auth_user_id = $2))
         OR ($1::text IS NULL AND auth_user_id = $2)
      ORDER BY id DESC LIMIT 50`,
    [digest, user?.id ?? null],
  )).rows : [];

  return <div className={`${layout.frame} ${page.shell}`}>
    <section className={page.panel}>
      <h1>{t("Theo dõi yêu cầu hỗ trợ")}</h1>
      <form className={page.form} action={bookingPath("/lien-he/theo-doi")}>
        <label>{t("Mã theo dõi")}<input name="ma" defaultValue={code.slice(0, 48)} required pattern="[0-9A-Fa-f]{48}"
          maxLength={48} spellCheck={false} autoComplete="off" /></label>
        <button className={layout.primary} type="submit">{t("Tra cứu")}</button>
      </form>
      {ma !== undefined && !cases.length && <p role="status">{t("Không tìm thấy yêu cầu. Kiểm tra mã hoặc đăng nhập đúng tài khoản đã gửi.")}</p>}
      {user && ma === undefined && !cases.length && <p>{t("Tài khoản này chưa có yêu cầu hỗ trợ.")}</p>}
      {user && ma !== undefined && <p><Link className={page.textLink} href="/lien-he/theo-doi">{t("Xem yêu cầu của tài khoản")}</Link></p>}
      <p><Link className={page.textLink} href="/lien-he">{t("Quay lại trang liên hệ")}</Link></p>
    </section>
    {cases.map((item) => <article key={item.id} className={page.panel}>
      <h2>#{item.id} · {t(supportTopicLabel(item.topic))}</h2>
      <p><strong>{t(supportStatus(item.started_at, item.resolved_at))}</strong></p>
      {item.reply && <p style={{ whiteSpace: "pre-wrap" }}>{item.reply}</p>}
    </article>)}
  </div>;
}
