"use client";

/**
 * 顶部导航（对应 Fuwari Navbar.astro）
 *
 * 独立的魔方入口页（/）隐藏顶部导航，保持纯碎开场；
 * 博客内容页（/blog 及其他子页）显示玻璃导航栏，并提供快速返回魔方封面的入口。
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Box, ChevronRight, Home, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import Search from "@/components/ui/Search";
import HuePicker from "@/components/ui/HuePicker";
import ThemeToggle from "@/components/ui/ThemeToggle";
import LanguageToggle from "@/components/ui/LanguageToggle";
import { siteConfig } from "@/config/site";
import { useI18n } from "@/lib/i18n";

export default function Header() {
  const { t } = useI18n();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  // 根路径 / 为独立魔方入口封面，不显示博客顶栏
  if (pathname === "/") {
    return null;
  }

  const navItems = [
    { href: "/blog", label: t("nav.home") },
    { href: "/archive", label: t("nav.archive") },
    { href: "/about", label: t("nav.about") },
  ];

  const isActive = (href: string) =>
    href === "/blog" ? pathname === "/blog" : pathname.startsWith(href);

  return (
    <header className="navbar-wrap">
      <nav className="navbar">
        <Link href="/blog" className="navbar__brand btn-plain" aria-label={siteConfig.name}>
          <Home aria-hidden="true" strokeWidth={1.8} />
          <span>{siteConfig.name}</span>
        </Link>

        <div className="navbar__links">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`navbar__link btn-plain${isActive(item.href) ? " is-active" : ""}`}
              aria-current={isActive(item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
          <a
            href="https://github.com/sui-colla"
            target="_blank"
            rel="noopener noreferrer"
            className="navbar__link btn-plain"
          >
            GitHub
            <ArrowUpRight className="external-icon" aria-hidden="true" size={14} />
          </a>
        </div>

        <div className="navbar__actions">
          <Search />
          <Link
            href="/"
            className="btn-plain icon-btn"
            title={t("nav.cover")}
            aria-label={t("nav.cover")}
          >
            <Box size={19} aria-hidden="true" />
          </Link>
          <HuePicker />
          <ThemeToggle />
          <LanguageToggle />
          <button
            type="button"
            className="btn-plain icon-btn navbar__menu-btn"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        {menuOpen && (
          <div id="mobile-navigation" className="mobile-navigation">
            <div className="mobile-navigation__inner">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="mobile-navigation__link"
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                  <ChevronRight size={20} aria-hidden="true" />
                </Link>
              ))}
              <Link
                href="/"
                className="mobile-navigation__link"
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.cover")}
                <Box size={18} aria-hidden="true" />
              </Link>
              <a
                href="https://github.com/sui-colla"
                target="_blank"
                rel="noopener noreferrer"
                className="mobile-navigation__link"
                onClick={() => setMenuOpen(false)}
              >
                GitHub
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
