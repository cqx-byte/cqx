/**
 * 站点封面入口（Server Component）
 *
 * 根路径 / 单独展示三阶仿动画魔方与「进入我的博客」入口；
 * 兼容旧的分页链接 /?page=N（N > 1），自动重定向至 /blog?page=N。
 */
import { redirect } from "next/navigation";
import LandingPortal from "@/components/content/LandingPortal";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Number(page);
  if (Number.isFinite(pageNum) && pageNum > 1) {
    redirect(`/blog?page=${Math.floor(pageNum)}`);
  }

  return <LandingPortal />;
}
