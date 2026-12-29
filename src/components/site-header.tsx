import Image from "next/image";
import { Search } from "lucide-react";
import { Suspense } from "react";
import { HeaderAdminNavLink } from "@/components/header-admin-nav-link";
import { HeaderAccountControls } from "@/components/header-account-controls";
import { HeaderSessionGate } from "@/components/header-session-gate";
import { SiteBreadcrumbs } from "@/components/site-breadcrumbs";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PrefetchLink } from "@/components/prefetch-link";
import { PublicNavLink } from "@/components/public-nav-link";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { Container } from "@/components/ui";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import { getCurrentLocale } from "@/lib/i18n";
import { buildLocalePath } from "@/lib/seo";
import { getEffectiveLocalizedSiteName, getSettingsMap } from "@/lib/settings";
import {
  buildSoftwareCategoryHref,
  softwareNavCategories,
} from "@/lib/software-category-navigation";

export function SiteHeader({ forceLocale }: { forceLocale?: Locale }) {
  return (
    <Suspense fallback={null}>
      <SiteHeaderContent forceLocale={forceLocale} />
    </Suspense>
  );
}

async function SiteHeaderContent({ forceLocale }: { forceLocale?: Locale }) {
  const [locale, settings] = await Promise.all([
    forceLocale ? Promise.resolve(forceLocale) : getCurrentLocale(),
    getSettingsMap(),
  ]);
  const headerUser = null;
  const t = getDictionary(locale);
  const brand = getEffectiveLocalizedSiteName(settings, locale, t.brand);
  const brandWordmark = brand.includes("ENHE") ? "ENHE AI" : brand;
  const homeHref = buildLocalePath("/", locale);
  const navItems = [
    { label: t.nav.home, href: homeHref },
    {
      label: t.nav.software,
      href: buildLocalePath("/software", locale),
      children: softwareNavCategories.map((category) => ({
        label: category.label[locale],
        href: buildSoftwareCategoryHref(category.name, locale),
        description: category.description[locale],
      })),
    },
    {
      label: locale === "en" ? "AI Models" : "AI模型",
      href: buildLocalePath("/ai-models", locale),
    },
    {
      label: locale === "en" ? "AI Community" : "AI社区",
      href: buildLocalePath("/forum", locale),
    },
    {
      label: locale === "en" ? "AI Resources" : "AI资源",
      href: buildLocalePath("/ai-skills", locale),
      children: [
        {
          label: t.nav.skillLearning,
          href: buildLocalePath("/skill-learning", locale),
          description:
            locale === "en"
              ? "AI courses and practical guides"
              : "AI 实战课程与使用指南",
        },
        {
          label: locale === "en" ? "AI Skills" : "AI Skills",
          href: buildLocalePath("/ai-skills", locale),
          description: locale === "en" ? "Browse installable AI Skill packs." : "浏览可安装的 AI 技能包。",
        },
        {
          label: locale === "en" ? "AI Workflow" : "AI 工作流",
          href: buildLocalePath("/comfyui-workflows", locale),
          description: locale === "en" ? "Find ComfyUI workflows for image, video, chat, and multimodal tasks." : "查找 ComfyUI 对话、文生图、图生图、视频和多模态工作流。",
        },
        {
          label: t.nav.onlineTools,
          href: buildLocalePath("/account-services", locale),
          description:
            locale === "en"
              ? "Account service guidance and access notes"
              : "AI账号服务咨询与使用说明",
        },
        {
          label:
            locale === "en"
              ? "Build Your Own X Navigator"
              : "Build Your Own X 项目导航器",
          href: buildLocalePath("/build-your-own-x", locale),
          description:
            locale === "en"
              ? "Free project selector for hands-on developers"
              : "免费项目筛选器，适合动手提升工程能力",
        },
        {
          label: locale === "en" ? "AI Table Cleaner" : "AI表格清洗",
          href: buildLocalePath("/online-tools/table-cleaner", locale),
          description:
            locale === "en"
              ? "Clean messy spreadsheets and get a business summary. ¥9.9 lifetime."
              : "乱表一键清洗+经营摘要，9.9 元终身买断、免费更新。",
        },
        {
          label: t.nav.aiTrends,
          href: buildLocalePath("/ai-trends", locale),
          description: locale === "en" ? "Explore practical AI use cases." : "探索 AI 应用场景。",
        },
        {
          label: locale === "en" ? "Smart SEO Audit" : "SEO智能巡检",
          href: buildLocalePath("/online-tools/seo-geo-audit", locale),
          description: locale === "en" ? "Check your website for SEO and GEO issues." : "检查网站的 SEO 和 GEO 问题。",
        },
      ],
    },
    { label: t.nav.aiNews, href: buildLocalePath("/ai-news", locale) },
    { label: t.nav.about, href: buildLocalePath("/about", locale) },
    {
      label: t.nav.search,
      href: buildLocalePath("/search", locale),
      icon: "search",
    },
  ] as const;

  return (
    <>
      <header className="site-header-transparent sticky top-0 z-50">
        <Container className="site-header-inner flex max-w-none items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
          <PrefetchLink
            href={buildLocalePath("/", locale)}
            prefetch={false}
            className="site-brand cursor-target group"
            aria-label={brand}
          >
            <span className="site-brand-mark" aria-hidden="true">
              <Image
                src="/images/brand/enhe-icon-gradient-transparent-cropped.png"
                alt={`${brandWordmark} logo`}
                width={92}
                height={60}
                className="site-brand-logo site-brand-logo-dark"
                priority
                unoptimized
              />
            </span>
            <span className="site-brand-wordmark">{brandWordmark}</span>
          </PrefetchLink>

          <NavigationMenu
            className="site-primary-nav hidden items-center lg:flex"
            aria-label={locale === "en" ? "Primary navigation" : "主导航"}
            viewport={false}
          >
            <NavigationMenuList className="site-primary-nav-list">
              {navItems.map((item) =>
                "children" in item ? (
                  <NavigationMenuItem key={item.href}>
                    <NavigationMenuTrigger className="site-nav-link site-nav-dropdown-trigger cursor-target">
                      {item.label}
                    </NavigationMenuTrigger>
                    <NavigationMenuContent className="site-nav-menu-content">
                      <NavigationMenuLink asChild>
                        <PublicNavLink
                          href={item.href}
                          exact
                          prefetch={false}
                          className="site-nav-dropdown-link cursor-target"
                        >
                          <span>{locale === "en" ? `All ${item.label}` : `查看全部${item.label}`}</span>
                          <small>{locale === "en" ? "Browse the full collection" : "浏览全部内容"}</small>
                        </PublicNavLink>
                      </NavigationMenuLink>
                      {item.children.map((child) => (
                        <NavigationMenuLink key={child.href} asChild>
                          <PublicNavLink
                            href={child.href}
                            exact={child.href === item.href}
                            prefetch={false}
                            className="site-nav-dropdown-link cursor-target"
                          >
                            <span>{child.label}</span>
                            <small>{child.description}</small>
                          </PublicNavLink>
                        </NavigationMenuLink>
                      ))}
                    </NavigationMenuContent>
                  </NavigationMenuItem>
                ) : (
                  <NavigationMenuItem key={item.href}>
                    <NavigationMenuLink asChild>
                      <PublicNavLink
                        href={item.href}
                        prefetch={false}
                        className="site-nav-link cursor-target"
                      >
                        {"icon" in item && item.icon === "search" ? (
                          <Search size={15} strokeWidth={1.8} aria-hidden="true" />
                        ) : null}
                        <span>{item.label}</span>
                      </PublicNavLink>
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                ),
              )}
              <NavigationMenuItem>
                <HeaderAdminNavLink
                  locale={locale}
                  label={t.nav.admin}
                  initialUser={headerUser}
                />
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>

          <div className="site-header-actions flex items-center gap-2">
            <HeaderAccountControls
              labels={{ login: t.nav.login, userFallback: t.nav.userFallback }}
              locale={locale}
              initialUser={headerUser}
            />
            <PrefetchLink href={buildLocalePath("/login", locale)} prefetch={false} className="sr-only">
              {t.nav.login}
            </PrefetchLink>
            <LanguageSwitcher locale={locale} labels={t.language} />
            <HeaderSessionGate
              locale={locale}
              labels={{
                admin: t.nav.admin,
                login: t.nav.login,
                menu: t.nav.menu,
                user: t.nav.user,
                zh: t.language.zh,
                en: t.language.en,
              }}
              navItems={navItems}
              initialUser={headerUser}
            />
          </div>
        </Container>
      </header>
      <SiteBreadcrumbs locale={locale === "en" ? "en" : "zh"} />
    </>
  );
}
