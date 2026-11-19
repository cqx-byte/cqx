"use client";

/**
 * 独立魔方入口封面（/）
 *
 * 首屏只展示三阶仿动画魔方从不规则聚合并复原的全过程，
 * 与下方醒目的「进入我的博客」主入口按钮，保持纯碎极简的开场视觉。
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import RubikHeroCanvas from "@/components/content/RubikHeroCanvas";
import ThemeToggle from "@/components/ui/ThemeToggle";
import LanguageToggle from "@/components/ui/LanguageToggle";
import { siteConfig } from "@/config/site";
import { useI18n } from "@/lib/i18n";

export default function LandingPortal() {
  const { t } = useI18n();

  return (
    <section className="landing-portal" aria-label={siteConfig.name}>
      <header className="landing-topbar">
        <div className="landing-brand">
          <span className="landing-brand__dot" aria-hidden="true" />
          <span className="landing-brand__name">{siteConfig.name}</span>
          <span className="landing-brand__tagline">{siteConfig.profile.bio}</span>
        </div>

        <div className="landing-controls">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <div className="landing-main">
        <div className="landing-cube-box">
          <div className="landing-cube-glow" aria-hidden="true" />
          <RubikHeroCanvas variant="portal" />
        </div>

        <div className="landing-cta-group">
          <Link href="/blog" className="landing-enter-btn">
            <span>{t("landing.enterBlog")}</span>
            <ArrowRight size={18} className="landing-enter-btn__arrow" aria-hidden="true" />
          </Link>
          <p className="landing-hint">{t("rubik.playHint")}</p>
        </div>
      </div>

      <div className="landing-bottom-spacer" aria-hidden="true" />
    </section>
  );
}
