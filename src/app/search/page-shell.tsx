import type { Metadata } from "next";
import { PublicSearchDialog } from "@/components/public-search-dialog";
import type { Locale } from "@/lib/dictionaries";
import {
  normalizePublicSearchQuery,
  searchPublicContent,
} from "@/lib/public-search";
import { buildLocalePath, buildPageMetadata } from "@/lib/seo";
import {
  getSearchEmptyRecommendations,
  hotSearchKeywords,
} from "@/lib/public-search-recommendations";

type SearchPageParams = Record<string, string | string[] | undefined>;
const pageSize = 30;

function parseSearchParams(params: SearchPageParams) {
  const query = normalizePublicSearchQuery(Array.isArray(params.q) ? params.q[0] : params.q);
  const page = typeof params.page === "string" && /^[1-9]\d*$/.test(params.page) ? Number(params.page) : 1;
  return { query, page: Number.isSafeInteger(page) ? page : 1 };
}

function searchHref(locale: Locale, query: string, page: number) {
  const path = buildLocalePath("/search", locale);
  if (!query) return path;
  const params = new URLSearchParams({ q: query });
  if (page > 1) params.set("page", String(page));
  return path + "?" + params.toString();
}

export function getSearchLanguageHrefs(params: SearchPageParams) {
  const { query, page } = parseSearchParams(params);
  return { zh: searchHref("zh", query, page), en: searchHref("en", query, page) };
}

const searchCopy = {
  zh: {
    title: "搜索",
    inputLabel: "搜索公开内容",
    placeholder: "搜索工具、模型、社区话题、资讯、趋势或教程",
    submit: "搜索",
    close: "关闭搜索",
    loading: "正在搜索...",
    initialText: "输入关键词开始搜索。",
    emptyText: "没有找到匹配的公开内容，请尝试其他关键词。",
    hotProductsTitle: "热门产品",
    hotKeywordsTitle: "热门搜索",
    errorText: "搜索暂时不可用，请稍后重试。",
    resultCount: "找到 {count} 条公开内容",
    pagination: "搜索结果分页",
    previous: "上一页",
    next: "下一页",
    pageText: "第 {page} / {pages} 页",
    types: {
      tool: "AI工具",
      software: "软件应用",
      online: "在线服务",
      ai_skill: "AI Skill",
      ai_workflow: "AI 工作流",
      ai_model: "本地 AI 模型",
      comfyui_workflow: "ComfyUI 工作流",
      news: "AI资讯",
      forum: "AI社区话题",
      trend: "AI趋势",
      tutorial: "AI教程",
      brand: "关于我们",
    },
  },
  en: {
    title: "Search",
    inputLabel: "Search public content",
    placeholder: "Search tools, models, topics, news, trends or tutorials",
    submit: "Search",
    close: "Close search",
    loading: "Searching...",
    initialText: "Enter a keyword to start searching.",
    emptyText: "No matching public content. Try another keyword.",
    hotProductsTitle: "Popular products",
    hotKeywordsTitle: "Popular searches",
    errorText: "Search is temporarily unavailable. Please try again later.",
    resultCount: "{count} public results",
    pagination: "Search result pages",
    previous: "Previous",
    next: "Next",
    pageText: "Page {page} of {pages}",
    types: {
      tool: "AI Tool",
      software: "Software",
      online: "Online service",
      ai_skill: "AI Skill",
      ai_workflow: "AI workflow",
      ai_model: "Local AI model",
      comfyui_workflow: "ComfyUI workflow",
      news: "AI News",
      forum: "Community topic",
      trend: "AI Trend",
      tutorial: "AI Tutorial",
      brand: "About Us",
    },
  },
} as const;

export function generateSearchPageMetadata(locale: Locale): Metadata {
  const isDbFreeMode = !process.env.DATABASE_URL?.trim();
  const metadata = buildPageMetadata({
    title: locale === "en" ? "Search ENHE AI" : "搜索 ENHE AI",
    description:
      isDbFreeMode
        ? locale === "en"
          ? "Public search content is not available in this local preview because it has not been verified."
          : "本地预览不提供公开搜索内容，因为相关内容尚未核验。"
        : locale === "en"
          ? "Search published ENHE AI tools, community topics, news, trend briefings, tutorials, and public brand information."
          : "搜索 ENHE AI 已发布的工具、社区话题、资讯、趋势简报、教程和公开品牌信息。",
    path: "/search",
    locale: locale === "en" ? "en_US" : "zh_CN",
    localeKey: locale,
  });

  return { ...metadata, robots: { index: false, follow: true } };
}

export async function SearchPageShell({
  searchParams,
  forceLocale,
}: {
  searchParams: Promise<SearchPageParams>;
  forceLocale: Locale;
}) {
  const params = await searchParams;
  const isDbFreeMode = !process.env.DATABASE_URL?.trim();
  const { query, page: requestedPage } = parseSearchParams(params);
  let failed = false;
  let results = [] as Awaited<ReturnType<typeof searchPublicContent>>;

  if (query) {
    try {
      results = await searchPublicContent(query, forceLocale);
    } catch {
      failed = true;
    }
  }

  const showEmptyRecommendations = Boolean(query) && !failed && results.length === 0 && !isDbFreeMode;
  const emptyRecommendations = showEmptyRecommendations
    ? await getSearchEmptyRecommendations(forceLocale)
    : [];
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  return (
    <main
      className="enhe-editorial-page public-search-page"
      data-content-status={isDbFreeMode ? "UNVERIFIED" : undefined}
    >
      <PublicSearchDialog
        searchPath={buildLocalePath("/search", forceLocale)}
        homePath={buildLocalePath("/", forceLocale)}
        query={query}
        results={results.slice(start, start + pageSize)}
        pagination={{
          total: results.length,
          page,
          totalPages,
          previous: page > 1 ? searchHref(forceLocale, query, page - 1) : undefined,
          next: page < totalPages ? searchHref(forceLocale, query, page + 1) : undefined,
        }}
        failed={failed}
        emptyRecommendations={emptyRecommendations}
        hotKeywords={showEmptyRecommendations ? hotSearchKeywords[forceLocale] : []}
        analyticsLocale={isDbFreeMode ? undefined : forceLocale}
        labels={
          isDbFreeMode
            ? {
                ...searchCopy[forceLocale],
                initialText:
                  forceLocale === "en"
                    ? "UNVERIFIED: Public search content has not been verified; this DB-free preview shows no results."
                    : "UNVERIFIED：公开搜索内容尚未核验，本地无数据库预览不展示结果。",
                emptyText:
                  forceLocale === "en"
                    ? "UNVERIFIED: Public search content has not been verified; this DB-free preview shows no results."
                    : "UNVERIFIED：公开搜索内容尚未核验，本地无数据库预览不展示结果。",
              }
            : searchCopy[forceLocale]
        }
      />
    </main>
  );
}
