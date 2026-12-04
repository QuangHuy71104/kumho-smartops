import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import shared from "../public.module.css";
import { newsArticles, newsTopics } from "./articles";
import styles from "./news.module.css";

export const metadata: Metadata = {
  title: "Tin tức và cẩm nang",
  description: "Cẩm nang chuẩn bị chuyến đi, thông tin đội xe, hành lý và thuê xe hợp đồng Kumho Samco.",
};

type NewsTopic = keyof typeof newsTopics;

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ "chu-de"?: string | string[] }> }) {
  const requestedTopic = (await searchParams)["chu-de"];
  const topic = typeof requestedTopic === "string" && Object.hasOwn(newsTopics, requestedTopic) ? requestedTopic as NewsTopic : null;
  const [lead, ...otherArticles] = newsArticles;
  const articles = topic ? newsArticles.filter((article) => article.topic === topic) : otherArticles;

  return <div className={`${shared.frame} ${styles.newsFrame}`}>
    <header className={styles.newsHeading}>
      <h1>Tin tức và cẩm nang</h1>
    </header>
    <nav className={styles.topics} aria-label="Chủ đề bài viết">
      <Link aria-current={!topic ? "page" : undefined} href="/tin-tuc">Tất cả</Link>
      {Object.entries(newsTopics).map(([key, name]) => (
        <Link aria-current={topic === key ? "page" : undefined} href={`/tin-tuc?chu-de=${key}`} key={key}>{name}</Link>
      ))}
    </nav>

    {!topic ? <article className={styles.lead}>
      <figure className={styles.leadImage}>
        <Image src={lead.image} alt={lead.imageAlt} fill sizes="(max-width: 720px) 92vw, 55vw" preload />
        <figcaption>Ảnh minh họa</figcaption>
      </figure>
      <div className={styles.leadCopy}>
        <p className={styles.topic}>{newsTopics[lead.topic]}</p>
        <h2>{lead.title}</h2>
        <p>{lead.summary}</p>
        <Link className={styles.leadAction} href={`/tin-tuc/${lead.slug}`} aria-label={`Đọc bài ${lead.title}`}>Đọc cẩm nang <span aria-hidden="true">→</span></Link>
      </div>
    </article> : null}

    <div className={styles.grid}>
      {articles.map((article) => (
        <article className={styles.card} key={article.slug}>
          <figure className={styles.cardImage}>
            <Image src={article.image} alt={article.imageAlt} fill sizes="(max-width: 560px) 91vw, (max-width: 900px) 44vw, 30vw" />
            <figcaption>Ảnh minh họa</figcaption>
          </figure>
          <div className={styles.cardCopy}>
            <p className={styles.topic}>{newsTopics[article.topic]}</p>
            <h2><Link href={`/tin-tuc/${article.slug}`}>{article.title}</Link></h2>
            <p>{article.summary}</p>
          </div>
        </article>
      ))}
    </div>
  </div>;
}
