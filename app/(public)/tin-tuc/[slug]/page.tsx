import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import shared from "../../public.module.css";
import { newsArticles, newsTopics } from "../articles";
import styles from "../news.module.css";

type ArticlePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return newsArticles.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = newsArticles.find((entry) => entry.slug === slug);
  return article ? { title: article.title, description: article.summary } : {};
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const article = newsArticles.find((entry) => entry.slug === slug);
  if (!article) notFound();

  const related = newsArticles.filter((entry) => entry.slug !== slug).slice(0, 2);

  return <div className={`${shared.frame} ${styles.newsFrame} ${styles.articleFrame}`}>
    <Link className={styles.backLink} href="/tin-tuc"><span aria-hidden="true">←</span> Tin tức và cẩm nang</Link>
    <article aria-labelledby="article-title">
      <header className={styles.articleHeading}>
        <Link className={styles.topic} href={`/tin-tuc?chu-de=${article.topic}`}>{newsTopics[article.topic]}</Link>
        <h1 id="article-title">{article.title}</h1>
        <p>{article.summary}</p>
      </header>
      <figure className={styles.articleImage}>
        <Image src={article.image} alt={article.imageAlt} fill sizes="(max-width: 730px) 91vw, 940px" preload />
        <figcaption>Ảnh minh họa</figcaption>
      </figure>
      <div className={styles.articleGrid}>
        <div className={styles.articleBody}>
          {article.sections.map(({ title, body }) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{body}</p>
            </section>
          ))}
          <Link className={shared.primary} href={article.action.href}>{article.action.label} <span aria-hidden="true">→</span></Link>
        </div>
        <aside className={styles.related} aria-labelledby="related-title">
          <h2 id="related-title">Đọc thêm</h2>
          <ul>{related.map((entry) => (
            <li key={entry.slug}>
              <Link href={`/tin-tuc/${entry.slug}`}>{entry.title} <span aria-hidden="true">→</span></Link>
            </li>
          ))}</ul>
        </aside>
      </div>
    </article>
  </div>;
}
