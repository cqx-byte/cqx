"use client";

/**
 * 博客内容主页（/blog）：
 * 杂志编排式结构 ——
 * 1) 顶部编辑部名片与站点遥测数据条（Editorial Masthead）
 * 2) 交互式专题标签筛选带（Topic Filter Ribbon）
 * 3) 左侧精选头条 + 对称双列文章网格 / 右侧粘性探索栏（热门 / 专题 / 导航）
 */
import { useState } from "react";
import Link from "next/link";
import {
  Archive,
  Box,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FolderKanban,
  Rss,
  Sparkles,
  User,
} from "lucide-react";
import Footer from "@/components/layout/Footer";
import PostCard from "@/components/content/PostCard";
import { siteConfig } from "@/config/site";
import { useI18n } from "@/lib/i18n";
import type { PostMeta } from "@/lib/content/posts";

interface Tag {
  tag: string;
  count: number;
}

interface Props {
  posts: PostMeta[];
  tags: Tag[];
  popularPosts: PostMeta[];
  page?: number;
}

const POSTS_PER_PAGE = 7;
const HIDDEN = -1;

const iconMap = {
  user: User,
  rss: Rss,
  github: Code2,
} as const;

function buildPages(current: number, last: number): number[] {
  let count = 1;
  let l = current;
  let r = current;
  const VISIBLE = 5;
  while (l > 1 && r < last && count + 2 <= VISIBLE) {
    count += 2;
    l -= 1;
    r += 1;
  }
  while (l > 1 && count < VISIBLE) {
    count += 1;
    l -= 1;
  }
  while (r < last && count < VISIBLE) {
    count += 1;
    r += 1;
  }

  const pages: number[] = [];
  if (l > 1) pages.push(1);
  if (l === 3) pages.push(2);
  if (l > 3) pages.push(HIDDEN);
  for (let i = l; i <= r; i += 1) pages.push(i);
  if (r < last - 2) pages.push(HIDDEN);
  if (r === last - 2) pages.push(last - 1);
  if (r < last) pages.push(last);
  return pages;
}

function pageHref(pageNum: number): string {
  return pageNum <= 1 ? "/blog" : `/blog?page=${pageNum}`;
}

export default function HomeContent({
  posts,
  tags,
  popularPosts,
  page = 1,
}: Props) {
  const { t, locale } = useI18n();
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const totalWords = posts.reduce((sum, item) => sum + item.wordCount, 0);
  const formattedWords =
    locale === "zh"
      ? totalWords >= 10000
        ? `${(totalWords / 10000).toFixed(1)}万`
        : totalWords.toLocaleString()
      : totalWords >= 1000
        ? `${(totalWords / 1000).toFixed(1)}k`
        : totalWords.toLocaleString();

  const totalPages = Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const startIdx = (currentPage - 1) * POSTS_PER_PAGE;
  const pagePosts = posts.slice(startIdx, startIdx + POSTS_PER_PAGE);
  const pages = buildPages(currentPage, totalPages);

  const filteredPosts = activeTag
    ? posts.filter((post) => post.tags?.includes(activeTag))
    : pagePosts;

  const showFeatured = activeTag === null && currentPage === 1 && filteredPosts.length > 0;
  const featuredPost = showFeatured ? filteredPosts[0] : null;
  const gridPosts = showFeatured ? filteredPosts.slice(1) : filteredPosts;

  const quickLinks = [
    { href: "/archive", label: t("nav.archive"), icon: Archive },
    { href: "/projects", label: t("nav.projects"), icon: FolderKanban },
    { href: "/now", label: t("nav.now"), icon: Sparkles },
    { href: "/about", label: t("nav.about"), icon: Compass },
  ];

  return (
    <div className="blog-page blog-enter">
      {/* 1. 编辑部名片与站点数据条 */}
      <section className="card-base blog-masthead onload-animation">
        <div className="blog-masthead__identity">
          <Link href="/about" className="blog-masthead__avatar-wrap" aria-label={t("nav.about")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={siteConfig.profile.avatar}
              alt={`${siteConfig.profile.name} avatar`}
              className="blog-masthead__avatar"
              width={512}
              height={512}
            />
          </Link>

          <div className="blog-masthead__info">
            <div className="blog-masthead__title-row">
              <h1 className="blog-masthead__name">{siteConfig.profile.name}</h1>
              <Link href="/" className="blog-cover-link">
                <Box size={14} aria-hidden="true" />
                <span>{t("nav.cover")}</span>
              </Link>
            </div>
            <p className="blog-masthead__bio">{siteConfig.profile.bio}</p>

            <div className="blog-masthead__socials">
              {siteConfig.profile.links.map((link) => {
                const Icon = iconMap[link.icon];
                const external = "external" in link && link.external;
                return external ? (
                  <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-regular blog-social-btn"
                    aria-label={link.name}
                    title={link.name}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    key={link.name}
                    href={link.href}
                    className="btn-regular blog-social-btn"
                    aria-label={link.name}
                    title={link.name}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <div className="blog-masthead__stats">
          <div className="blog-stat-cell">
            <span className="blog-stat-cell__value">{posts.length}</span>
            <span className="blog-stat-cell__label">{t("blog.statPosts")}</span>
          </div>
          <div className="blog-stat-cell">
            <span className="blog-stat-cell__value">{formattedWords}</span>
            <span className="blog-stat-cell__label">{t("blog.statWords")}</span>
          </div>
          <div className="blog-stat-cell">
            <span className="blog-stat-cell__value">{tags.length}</span>
            <span className="blog-stat-cell__label">{t("blog.statTags")}</span>
          </div>
        </div>
      </section>

      {/* 2. 专题筛选胶囊带 */}
      {tags.length > 0 && (
        <div
          className="blog-filter-bar onload-animation"
          role="region"
          aria-label={t("nav.tags")}
          style={{ animationDelay: "calc(var(--content-delay) + 40ms)" }}
        >
          <button
            type="button"
            className={`blog-filter-pill${activeTag === null ? " is-active" : ""}`}
            aria-pressed={activeTag === null}
            onClick={() => setActiveTag(null)}
          >
            <span>{t("blog.allTopics")}</span>
            <span className="blog-filter-pill__count">{posts.length}</span>
          </button>

          {tags.slice(0, 9).map(({ tag, count }) => (
            <button
              key={tag}
              type="button"
              className={`blog-filter-pill${activeTag === tag ? " is-active" : ""}`}
              aria-pressed={activeTag === tag}
              onClick={() => setActiveTag((current) => (current === tag ? null : tag))}
            >
              <span>{tag}</span>
              <span className="blog-filter-pill__count">{count}</span>
            </button>
          ))}
        </div>
      )}

      {/* 3. 主体两栏杂志布局：左侧文章流 + 右侧粘性探索栏 */}
      <div className="blog-layout">
        <div className="blog-feed">
          {filteredPosts.length === 0 ? (
            <div className="card-base empty-state">{t("home.empty")}</div>
          ) : (
            <>
              {featuredPost && (
                <PostCard
                  key={featuredPost.slug}
                  post={featuredPost}
                  index={0}
                  variant="featured"
                  issueNumber="01"
                  showDivider={false}
                />
              )}

              {gridPosts.length > 0 && (
                <div className="editorial-grid">
                  {gridPosts.map((post, idx) => {
                    const num = activeTag
                      ? idx + 1
                      : startIdx + (showFeatured ? idx + 2 : idx + 1);
                    return (
                      <PostCard
                        key={post.slug}
                        post={post}
                        index={idx + (showFeatured ? 1 : 0)}
                        variant="tile"
                        issueNumber={String(num).padStart(2, "0")}
                        showDivider={false}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTag === null && totalPages > 1 && (
            <nav className="pagination" aria-label={t("pagination.aria")}>
              {currentPage > 1 ? (
                <Link
                  href={pageHref(currentPage - 1)}
                  className="pagination__arrow btn-card"
                  aria-label={t("pagination.prev")}
                >
                  <ChevronLeft size={24} aria-hidden="true" />
                </Link>
              ) : (
                <span className="pagination__arrow btn-card disabled" aria-hidden="true">
                  <ChevronLeft size={24} />
                </span>
              )}

              <div className="pagination__pages">
                {pages.map((p, index) =>
                  p === HIDDEN ? (
                    <span key={`hidden-${index}`} className="pagination__page">
                      …
                    </span>
                  ) : p === currentPage ? (
                    <span key={p} className="pagination__page pagination__page--current">
                      {p}
                    </span>
                  ) : (
                    <Link
                      key={p}
                      href={pageHref(p)}
                      className="pagination__page btn-card"
                      aria-label={`${t("pagination.next")} ${p}`}
                    >
                      {p}
                    </Link>
                  )
                )}
              </div>

              {currentPage < totalPages ? (
                <Link
                  href={pageHref(currentPage + 1)}
                  className="pagination__arrow btn-card"
                  aria-label={t("pagination.next")}
                >
                  <ChevronRight size={24} aria-hidden="true" />
                </Link>
              ) : (
                <span className="pagination__arrow btn-card disabled" aria-hidden="true">
                  <ChevronRight size={24} />
                </span>
              )}
            </nav>
          )}
        </div>

        <aside className="blog-rail" aria-label={t("nav.explore")}>
          {popularPosts.length > 0 && (
            <div className="card-base rail-card onload-animation">
              <div className="widget__title">{t("popular.title")}</div>
              <div className="rail-card__body">
                {popularPosts.slice(0, 5).map((post, idx) => (
                  <Link
                    key={post.slug}
                    href={`/posts/${post.slug}`}
                    className="rail-rank-link"
                  >
                    <span className="rail-rank-num">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="rail-rank-title">{post.title}</span>
                    <span className="rail-rank-time">
                      {post.readingTime}m
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {tags.length > 0 && (
            <div
              className="card-base rail-card onload-animation"
              style={{ animationDelay: "calc(var(--content-delay) + 50ms)" }}
            >
              <div className="widget__title">{t("nav.tags")}</div>
              <div className="rail-card__body rail-tags">
                {tags.map(({ tag, count }) => (
                  <Link
                    key={tag}
                    href={`/tags/${encodeURIComponent(tag)}`}
                    className="rail-tag-chip"
                  >
                    <span>{tag}</span>
                    <span className="rail-tag-count">{count}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div
            className="card-base rail-card onload-animation"
            style={{ animationDelay: "calc(var(--content-delay) + 100ms)" }}
          >
            <div className="widget__title">{t("blog.exploreQuick")}</div>
            <div className="rail-card__body rail-explore-grid">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className="rail-explore-tile">
                    <Icon size={15} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      <Footer />
    </div>
  );
}
