/**
 * 首页主视觉舞台：三阶仿动画魔方从不规则聚合并复原
 *
 * 铺满视口宽度并通过负外边距向上延伸到页面顶端，让 sticky 导航栏浮在上方；
 * 底部通过柔和渐隐融入全站流动的绿粉极光背景。
 */
import RubikHeroCanvas from "@/components/content/RubikHeroCanvas";

export default function HomeBanner() {
  return (
    <div className="home-banner">
      <div className="home-banner__glow" aria-hidden="true" />
      <RubikHeroCanvas />
      <div className="home-banner__shade" aria-hidden="true" />
    </div>
  );
}
