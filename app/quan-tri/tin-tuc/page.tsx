import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MANAGED_NEWS_SLUG, newsFields, publishedNews, publishNews } from "../../../lib/server/db/passenger-news";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { getCurrentAppUser, requireManager } from "../../../lib/supabase/server";
import { newsTopics } from "../../(public)/tin-tuc/articles";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import records from "../../_components/PortalRecords.module.css";
import form from "../../ve-xe/lich-chay/timetable.module.css";

export const metadata: Metadata = { title: "Quản lý tin tức" };
const path = "/quan-tri/tin-tuc";

export default async function ManageNews({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const [{ loi }, lastPosts] = await Promise.all([searchParams, publishedNews()]);
  const items = lastPosts.filter(({ slug }) => MANAGED_NEWS_SLUG.test(slug));

  async function publish(fields: FormData) {
    "use server";
    const manager = await requireManager();
    const article = newsFields.safeParse(Object.fromEntries(fields));
    if (!article.success) redirect(path + "?loi=noi-dung");
    await publishNews(article.data, manager.id);
    redirect(path);
  }

  async function withdraw(fields: FormData) {
    "use server";
    await requireManager();
    const slug = String(fields.get("baiViet") ?? "");
    if (MANAGED_NEWS_SLUG.test(slug)) {
      await getWorkspacePool().query("UPDATE public.passenger_news_posts SET withdrawn_at = now() WHERE slug = $1 AND withdrawn_at IS NULL", [slug]);
    }
    redirect(path);
  }

  return <PortalRecordPage activePath="/quan-tri" title="Quản lý tin tức" subtitle="Đăng thông báo đã xác nhận lên website." actions={<PortalPageLink href="/tin-tuc">Xem trang tin tức</PortalPageLink>}>
    <section className={`${records.panel} ${records.detail}`}>
      <h2>Đăng bài mới</h2>
      {loi === "noi-dung" && <p role="alert">Kiểm tra tiêu đề, mô tả, chủ đề và nội dung bài viết.</p>}
      <form className={form.form} action={publish}>
        <label>Tiêu đề<input name="title" required minLength={4} maxLength={150} /></label>
        <label>Chủ đề<select name="topic">{Object.entries(newsTopics).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Tóm tắt<textarea name="summary" required minLength={10} maxLength={300} rows={3} /></label>
        <label>Nội dung<textarea name="body" required minLength={20} maxLength={9000} rows={6} /></label>
        <div><button type="submit">Đăng bài</button></div>
      </form>
    </section>
    <section className={`${records.panel} ${records.detail}`}>
      <h2>Thông báo đã đăng</h2>
      {items.length ? <ul>{items.map((item) => <li key={item.slug}>
        <PortalPageLink href={`/tin-tuc/${item.slug}`}>{item.title}</PortalPageLink>
        <form action={withdraw}><button name="baiViet" value={item.slug}>Gỡ bài</button></form>
      </li>)}</ul> : <p>Chưa có thông báo nào được đăng từ cổng quản lý.</p>}
    </section>
  </PortalRecordPage>;
}
