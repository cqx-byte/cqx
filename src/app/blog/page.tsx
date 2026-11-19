/**
 * 博客内容主页（Server Component — /blog）
 *
 * 服务端预取文章列表、标签、热门文章数据，传递给客户端 HomeContent 组件以杂志排版呈现。
 * 分页通过 ?page=N 查询参数实现，由 searchParams 读取。
 */
import type { Metadata } from "next";
import { getAllPosts, getAllTags, getPopularPosts } from "@/lib/content/posts";
import HomeContent from "@/components/content/HomeContent";

export const metadata: Metadata = {
  title: "首页",
};

export default async function BlogHome({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const posts = getAllPosts();
  const tags = getAllTags();
  const popularPosts = getPopularPosts(5);

  return (
    <HomeContent
      posts={posts}
      tags={tags}
      popularPosts={popularPosts}
      page={Number(page) || 1}
    />
  );
}
