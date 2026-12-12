import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { newsArticles, type NewsArticle } from "../../../app/(public)/tin-tuc/articles";
import { operatingDate } from "../../../app/_lib/operating-time";
import { getWorkspacePool } from "./workspace-pool";

export const newsFields = z.object({
  title: z.string().trim().min(4).max(150),
  summary: z.string().trim().min(10).max(300),
  body: z.string().trim().min(20).max(9000),
  topic: z.enum(["cam-nang", "dich-vu"]),
});

export const MANAGED_NEWS_SLUG = /^thong-bao-[0-9a-f]{20}$/u;

export async function publishedNews(slug?: string): Promise<[NewsArticle, ...NewsArticle[]]> {
  if (!process.env.DATABASE_URL?.trim()) return newsArticles;
  const editorial = await getWorkspacePool().query<{
    slug: string; title: string; summary: string; body: string; topic: NewsArticle["topic"]; published_at: Date;
  }>(`SELECT slug, title, summary, body, topic, published_at
      FROM public.passenger_news_posts WHERE withdrawn_at IS NULL AND ($1::text IS NULL OR slug = $1)
      ORDER BY published_at DESC, slug LIMIT 30`, [slug ?? null]).catch(() => null);
  if (!editorial?.rows.length) return newsArticles;
  const articles = editorial.rows.map((row): NewsArticle => ({
    slug: row.slug, title: row.title, summary: row.summary, topic: row.topic, publishedAt: operatingDate(row.published_at),
    image: "/kumhogo-ticket-counter.webp", imageAlt: "Quầy vé nhà xe",
    sections: [{ title: "Nội dung", body: row.body }],
    action: { label: "Liên hệ hỗ trợ", href: "/lien-he" },
  }));
  return [articles[0], ...articles.slice(1), ...newsArticles];
}

export async function publishNews(fields: z.infer<typeof newsFields>, actor: string) {
  const slug = "thong-bao-" + randomBytes(10).toString("hex");
  await getWorkspacePool().query(
    "INSERT INTO public.passenger_news_posts (slug, title, summary, body, topic, author_id) VALUES ($1, $2, $3, $4, $5, $6)",
    [slug, fields.title, fields.summary, fields.body, fields.topic, actor],
  );
}
