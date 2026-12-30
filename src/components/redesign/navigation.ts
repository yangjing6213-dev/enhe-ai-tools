import type { RedesignLocale, RedesignNavItem } from "./types";
import { wordsPath } from "@/lib/words-2027/product";

export function isExactCurrentPage(pathname: string | undefined, href: string) {
  return pathname === href;
}

export function isCurrentNavigationItem(pathname: string | undefined, item: RedesignNavItem) {
  if (!pathname) return false;
  const matchesPath = (href: string) =>
    pathname === href || (href !== "/" && href !== "/en" && pathname.startsWith(`${href}/`));

  return matchesPath(item.href) || Boolean(item.children?.some((child) => matchesPath(child.href)));
}

export const supportChatPath = "/chat/invite/m7njMY1arIbqYKeT57KNiQfi8Tt8p_BiXRkkY3-nkeQ";

export const REDESIGN_NAV_ITEMS = {
  zh: [
    { label: "首页", href: "/" },
    { label: "AI工具", href: "/software" },
    { label: "AI模型", href: "/ai-models" },
    { label: "AI社区", href: "/forum" },
    {
      label: "AI资源",
      href: "/ai-skills",
      children: [
        { label: "AI Skills", href: "/ai-skills" },
        { label: "AI 工作流", href: "/comfyui-workflows" },
        { label: "AI服务", href: "/account-services" },
        { label: "AI表格清洗", href: "/online-tools/table-cleaner" },
        { label: "AI 想对你说", href: wordsPath },
        { label: "AI应用场景", href: "/ai-trends" },
        { label: "SEO智能巡检", href: "/online-tools/seo-geo-audit" },
      ],
    },
    { label: "AI资讯", href: "/ai-news" },
    {
      label: "支持",
      href: "/contact",
      children: [
        { label: "24/7在线支持", href: supportChatPath },
        { label: "联系我们", href: "/contact" },
      ],
    },
  ],
  en: [
    { label: "Home", href: "/en" },
    { label: "AI Tools", href: "/en/software" },
    { label: "AI Models", href: "/en/ai-models" },
    { label: "AI Community", href: "/en/forum" },
    {
      label: "AI Resources",
      href: "/en/ai-skills",
      children: [
        { label: "AI Skills", href: "/en/ai-skills" },
        { label: "AI Workflow", href: "/en/comfyui-workflows" },
        { label: "AI Services", href: "/en/account-services" },
        { label: "AI Table Cleaner", href: "/en/online-tools/table-cleaner" },
        { label: "AI Words for You", href: `/en${wordsPath}` },
        { label: "AI Use Cases", href: "/en/ai-trends" },
        { label: "Smart SEO Audit", href: "/en/online-tools/seo-geo-audit" },
      ],
    },
    { label: "AI News", href: "/en/ai-news" },
    {
      label: "Support",
      href: "/en/contact",
      children: [
        { label: "24/7 Online Support", href: supportChatPath },
        { label: "Contact Us", href: "/en/contact" },
      ],
    },
  ],
} as const satisfies Record<RedesignLocale, ReadonlyArray<RedesignNavItem>>;

export const REDESIGN_ZH_NAV_ITEMS = REDESIGN_NAV_ITEMS.zh;
export const REDESIGN_EN_NAV_ITEMS = REDESIGN_NAV_ITEMS.en;
