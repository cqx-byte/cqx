"use client";

/**
 * 文章卡片
 *
 * - featured：/blog 首篇头条大卡，左文右数理装饰面板
 * - tile：杂志双列方块网格，期号 + 分类 + 标题 + 摘要 + 单行底栏
 * - list：默认横向列表卡片（标签详情等列表页使用）
 */
import Link from "next/link";
import { ArrowRight, Calendar, ChevronRight, Folder, Tag } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { PostMeta } from "@/lib/content/posts";

interface Props {
  post: PostMeta;
  index?: number;
  showDivider?: boolean;
  variant?: "list" | "tile" | "featured";
  issueNumber?: string;
}

export default function PostCard({
  post,
  index = 0,
  showDivider = true,
  variant = "list",
  issueNumber,
}: Props) {
  const { t } = useI18n();
  const [category, ...restTags] = post.tags ?? [];
  const tags = restTags.length > 0 ? restTags : (post.tags ?? []);

  if (variant === "featured") {
    return (
      <article
        className="post-card post-card--featured onload-animation"
        style={{ animationDelay: `calc(var(--content-delay) + ${index * 45}ms)` }}
      >
        <div className="featured-card__grid">
          <div className="featured-card__main">
            <div className="featured-card__eyebrow">
              <span className="featured-badge">{t("blog.featuredBadge")}</span>
              {category ? (
                <Link
                  href={`/tags/${encodeURIComponent(category)}`}
                  className="post-card__category"
                >
                  {category}
                </Link>
              ) : (
                <span className="post-card__category">{t("post.uncategorized")}</span>
              )}
              <time className="post-card__tile-date" dateTime={post.date}>
                {post.date}
              </time>
            </div>

            <Link href={`/posts/${post.slug}`} className="featured-card__title">
              {post.title}
            </Link>

            <p className="featured-card__desc">{post.summary}</p>

            <div className="featured-card__bottom">
              <div className="post-card__tile-tags">
                {restTags.slice(0, 3).map((tag) => (
                  <Link
                    key={tag}
                    href={`/tags/${encodeURIComponent(tag)}`}
                    className="tag-chip"
                  >
                    {tag}
                  </Link>
                ))}
              </div>

              <Link href={`/posts/${post.slug}`} className="featured-card__cta">
                <span>{t("home.readPost")}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <aside className="featured-card__aside" aria-hidden="true">
            <svg
              className="featured-card__cube-art"
              viewBox="0 0 120 120"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <polygon
                points="60,12 104,36 60,60 16,36"
                fill="rgba(52, 211, 153, 0.2)"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <polygon
                points="16,36 60,60 60,108 16,84"
                fill="rgba(45, 212, 191, 0.14)"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <polygon
                points="104,36 104,84 60,108 60,60"
                fill="rgba(244, 114, 182, 0.2)"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <line x1="30.6" y1="28" x2="74.6" y2="52" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="45.3" y1="20" x2="89.3" y2="44" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="30.6" y1="44" x2="74.6" y2="20" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="45.3" y1="52" x2="89.3" y2="28" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="30.6" y1="44" x2="30.6" y2="92" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="45.3" y1="52" x2="45.3" y2="100" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="74.6" y1="52" x2="74.6" y2="100" stroke="currentColor" strokeOpacity="0.45" />
              <line x1="89.3" y1="44" x2="89.3" y2="92" stroke="currentColor" strokeOpacity="0.45" />
            </svg>

            <span className="featured-card__issue">{issueNumber ?? "01"}</span>

            <div className="featured-card__metrics">
              <span>
                {post.readingTime} {t("post.readingTime")}
              </span>
              <span>
                {post.wordCount.toLocaleString()} {t("post.wordCount")}
              </span>
            </div>
          </aside>
        </div>
      </article>
    );
  }

  if (variant === "tile") {
    return (
      <article
        className="post-card post-card--tile onload-animation"
        style={{ animationDelay: `calc(var(--content-delay) + ${index * 55}ms)` }}
      >
        <div className="post-card__body">
          <div className="post-card__tile-top">
            <div className="post-card__tile-lead">
              {issueNumber && <span className="post-card__issue">{issueNumber}</span>}
              {category ? (
                <Link
                  href={`/tags/${encodeURIComponent(category)}`}
                  className="post-card__category"
                >
                  {category}
                </Link>
              ) : (
                <span className="post-card__category">{t("post.uncategorized")}</span>
              )}
            </div>
            <time className="post-card__tile-date" dateTime={post.date}>
              {post.date}
            </time>
          </div>

          <Link href={`/posts/${post.slug}`} className="post-card__title">
            {post.title}
          </Link>

          <p className="post-card__desc">{post.summary}</p>

          <div className="post-card__editorial-foot">
            <div className="post-card__tile-tags">
              {restTags.slice(0, 2).map((tag) => (
                <Link
                  key={tag}
                  href={`/tags/${encodeURIComponent(tag)}`}
                  className="tag-chip"
                >
                  {tag}
                </Link>
              ))}
            </div>

            <Link href={`/posts/${post.slug}`} className="post-card__tile-more">
              <span>
                {post.readingTime} {t("post.readingTime")}
              </span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </article>
    );
  }

  return (
    <>
      <article
        className="post-card onload-animation"
        style={{ animationDelay: `calc(var(--content-delay) + ${index * 50}ms)` }}
      >
        <div className="post-card__body">
          <Link href={`/posts/${post.slug}`} className="post-card__title">
            {post.title}
            {/* 移动端标题内联箭头（Fuwari: md:hidden translate-y-0.5） */}
            <ChevronRight className="title-chevron" aria-hidden="true" strokeWidth={1.8} />
          </Link>

          <div className="post-card__meta">
            <div className="meta-item">
              <span className="meta-icon" aria-hidden="true">
                <Calendar size={15} />
              </span>
              <time className="meta-text" dateTime={post.date}>
                {post.date}
              </time>
            </div>

            <div className="meta-item">
              <span className="meta-icon" aria-hidden="true">
                <Folder size={15} />
              </span>
              {category ? (
                <Link
                  href={`/tags/${encodeURIComponent(category)}`}
                  className="meta-text"
                >
                  {category}
                </Link>
              ) : (
                <span className="meta-text">{t("post.uncategorized")}</span>
              )}
            </div>

            {tags.length > 0 && (
              <div className="meta-item">
                <span className="meta-icon" aria-hidden="true">
                  <Tag size={15} />
                </span>
                <span className="meta-text">
                  {tags.map((tag, i) => (
                    <span key={tag}>
                      {i > 0 && <span className="meta-sep">/</span>}
                      {tag}
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>

          <p className="post-card__desc">{post.summary}</p>

          <div className="post-card__stats">
            <span>
              {post.wordCount.toLocaleString()} {t("post.wordCount")}
            </span>
            <span>|</span>
            <span>
              {post.readingTime} {t("post.readingTime")}
            </span>
          </div>
        </div>

        <Link
          href={`/posts/${post.slug}`}
          className="post-card__enter btn-regular"
          aria-label={post.title}
        >
          <ChevronRight aria-hidden="true" strokeWidth={1.8} />
        </Link>
      </article>
      {showDivider && <div className="post-card__divider" aria-hidden="true" />}
    </>
  );
}
