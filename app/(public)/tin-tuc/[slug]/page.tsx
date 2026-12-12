import { bookingPath } from "../../../../lib/booking-demo-path";
import { publicPreferences, publicTranslator } from "../../_lib/preferences";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import shared from "../../public.module.css";
import { localizeNews, newsTopics } from "../articles";
import { publishedNews } from "../../../../lib/server/db/passenger-news";
import styles from "../news.module.css";

type ArticlePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const [t, { language }] = await Promise.all([publicTranslator(), publicPreferences()]);
  const { slug } = await params;
  const rawArticle = (await publishedNews(slug)).find((entry) => entry.slug === slug);
  const article = rawArticle ? localizeNews(rawArticle, language) : undefined;
  return article ? { title: t(article.title), description: t(article.summary) } : {};
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const t = await publicTranslator();
  const { language } = await publicPreferences();
  const { slug } = await params;
  const [items, current] = await Promise.all([publishedNews(), publishedNews(slug)]);
  const rawArticle = current.find((entry) => entry.slug === slug);
  if (!rawArticle) notFound();
  const article = localizeNews(rawArticle, language);

  const related = items.filter((entry) => entry.slug !== slug).slice(0, 2).map((entry) => localizeNews(entry, language));

  return <div className={`${shared.frame} ${styles.newsFrame} ${styles.articleFrame}`}>
    <Link className={styles.backLink} href="/tin-tuc"><span aria-hidden="true">←</span>{" " + t("Tin tức và cẩm nang")}</Link>
    <article aria-labelledby="article-title">
      <header className={styles.articleHeading}>
        <Link className={styles.topic} href={`/tin-tuc?chu-de=${article.topic}`}>{t(newsTopics[article.topic])}</Link>
        {article.publishedAt && <time className={styles.published} dateTime={article.publishedAt}>{article.publishedAt.split("-").reverse().join("/")}</time>}
        <h1 id="article-title">{t(article.title)}</h1>
        <p>{t(article.summary)}</p>
      </header>
      <figure className={styles.articleImage}>
        <Image src={bookingPath(article.image)} alt={t(article.imageAlt)} fill sizes="(max-width: 730px) 91vw, 940px" preload />
        <figcaption>{t("Ảnh minh họa")}</figcaption>
      </figure>
      <div className={styles.articleGrid}>
        <div className={styles.articleBody}>
          {article.sections.map(({ title, body }) => (
            <section key={title}>
              <h2>{t(title)}</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>{t(body)}</p>
            </section>
          ))}
          <Link className={shared.primary} href={article.action.href}>{t(article.action.label)} <span aria-hidden="true">→</span></Link>
        </div>
        <aside className={styles.related} aria-labelledby="related-title">
          <h2 id="related-title">{t("Đọc thêm")}</h2>
          <ul>{related.map((entry) => (
            <li key={entry.slug}>
              <Link href={`/tin-tuc/${entry.slug}`}>{t(entry.title)} <span aria-hidden="true">→</span></Link>
            </li>
          ))}</ul>
        </aside>
      </div>
    </article>
  </div>;
}
