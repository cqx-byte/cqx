/**
 * 全站流动绿粉极光背景（GPU 合成光团 + 鼠标轨迹细长彩色流光弧线画布）
 *
 * 固定铺满视口、不拦截指针事件：
 * - 明亮模式下呈清透薄荷翡翠绿 ↔ 樱花绯粉流动光感，鼠标划过时留下细长多彩流光弧线
 * - 暗色模式下切换为深墨翡翠底上的霓虹绿 ↔ 樱花粉极光与屏幕叠加彩色弧线光影
 */
import AuroraRippleCanvas from "@/components/layout/AuroraRippleCanvas";

export default function FlowingAuroraBg() {
  return (
    <div className="aurora-bg" aria-hidden="true">
      <div className="aurora-orb aurora-orb--mint" />
      <div className="aurora-orb aurora-orb--sakura" />
      <div className="aurora-orb aurora-orb--jade" />
      <div className="aurora-orb aurora-orb--rose" />
      <AuroraRippleCanvas />
      <div className="aurora-sheen" />
      <div className="aurora-grain" />
    </div>
  );
}
