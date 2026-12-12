import { bookingPath } from "../../../lib/booking-demo-path";
import { localizedMetadata, publicPreferences, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import shared from "../public.module.css";
import { localizeNews, newsTopics } from "./articles";
import { publishedNews } from "../../../lib/server/db/passenger-news";
import styles from "./news.module.css";

const metadata: Metadata = {
  title: "Tin tức và cẩm nang",
  description: "Cẩm nang chuẩn bị chuyến đi, thông tin đội xe, hành lý và thuê xe hợp đồng Kumho Samco.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

type NewsTopic = keyof typeof newsTopics;

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ "chu-de"?: string | string[] }> }) {
  const [t, { language }] = await Promise.all([publicTranslator(), publicPreferences()]);
  const requestedTopic = (await searchParams)["chu-de"];
  const topic = typeof requestedTopic === "string" && Object.hasOwn(newsTopics, requestedTopic) ? requestedTopic as NewsTopic : null;
  const latest = await publishedNews();
  const lead = localizeNews(latest[0], language);
  const articles = (topic ? latest.filter((article) => article.topic === topic) : latest.slice(1)).map((article) => localizeNews(article, language));

  return <div className={`${shared.frame} ${styles.newsFrame}`}>
    <header className={styles.newsHeading}>
      <h1>{t("Tin tức và cẩm nang")}</h1>
    </header>
    <nav className={styles.topics} aria-label={t("Chủ đề bài viết")}>
      <Link aria-current={!topic ? "page" : undefined} href="/tin-tuc">{t("Tất cả")}</Link>
      {Object.entries(newsTopics).map(([key, name]) => (
        <Link aria-current={topic === key ? "page" : undefined} href={`/tin-tuc?chu-de=${key}`} key={key}>{t(name)}</Link>
      ))}
    </nav>

    {!topic ? <article className={styles.lead}>
      <figure className={styles.leadImage}>
        <Image src={bookingPath(lead.image)} alt={t(lead.imageAlt)} fill sizes="(max-width: 720px) 92vw, 55vw" preload />
        <figcaption>{t("Ảnh minh họa")}</figcaption>
      </figure>
      <div className={styles.leadCopy}>
        <p className={styles.topic}>{t(newsTopics[lead.topic])}</p>
        {lead.publishedAt && <time dateTime={lead.publishedAt}>{lead.publishedAt.split("-").reverse().join("/")}</time>}
        <h2>{t(lead.title)}</h2>
        <p>{t(lead.summary)}</p>
        <Link className={styles.leadAction} href={`/tin-tuc/${lead.slug}`} aria-label={t("Đọc bài {title}", { title: t(lead.title) })}>{t("Đọc cẩm nang") + " "}<span aria-hidden="true">→</span></Link>
      </div>
    </article> : null}

    <div className={styles.grid}>
      {articles.map((article) => (
        <article className={styles.card} key={article.slug}>
          <figure className={styles.cardImage}>
            <Image src={bookingPath(article.image)} alt={t(article.imageAlt)} fill sizes="(max-width: 560px) 91vw, (max-width: 900px) 44vw, 30vw" />
            <figcaption>{t("Ảnh minh họa")}</figcaption>
          </figure>
          <div className={styles.cardCopy}>
            <p className={styles.topic}>{t(newsTopics[article.topic])}</p>
            {article.publishedAt && <time dateTime={article.publishedAt}>{article.publishedAt.split("-").reverse().join("/")}</time>}
            <h2><Link href={`/tin-tuc/${article.slug}`}>{t(article.title)}</Link></h2>
            <p>{t(article.summary)}</p>
          </div>
        </article>
      ))}
    </div>
  </div>;
}
