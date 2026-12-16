import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

Object.assign(globalThis, { React });

const dataReads = vi.hoisted(() => ({
  toolFindMany: vi.fn(),
  tutorialFindMany: vi.fn(),
  newsArticleFindMany: vi.fn(),
  forumPostFindMany: vi.fn(),
  trendSummaries: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    tool: { findMany: dataReads.toolFindMany },
    tutorial: { findMany: dataReads.tutorialFindMany },
    newsArticle: { findMany: dataReads.newsArticleFindMany },
    forumPost: { findMany: dataReads.forumPostFindMany },
  },
}));

vi.mock("@/lib/ai-trends", () => ({
  getAiTrendBriefingSummaries: dataReads.trendSummaries,
  localizeAiTrendBriefingView: (briefing: unknown) => briefing,
}));

vi.mock("next/dynamic", () => ({
  default: () => function MockSearchStrands() {
    return null;
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/components/prefetch-link", () => ({
  PrefetchLink: ({
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", props, children),
}));

const dbFreePageCases = [
  { locale: "zh", searchParams: {}, expectedText: "公开搜索内容尚未核验" },
  { locale: "zh", searchParams: { q: "ai" }, expectedText: "公开搜索内容尚未核验" },
  { locale: "en", searchParams: {}, expectedText: "Public search content has not been verified" },
  { locale: "en", searchParams: { q: "ai" }, expectedText: "Public search content has not been verified" },
] as const;

describe("E1-NB-R21 public search DB-free preview", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    delete process.env.DATABASE_URL;
    dataReads.toolFindMany.mockResolvedValue([]);
    dataReads.tutorialFindMany.mockResolvedValue([]);
    dataReads.newsArticleFindMany.mockResolvedValue([]);
    dataReads.forumPostFindMany.mockResolvedValue([]);
    dataReads.trendSummaries.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.DATABASE_URL;
  });

  it("returns no results without reaching public data reads when DATABASE_URL is unset", async () => {
    const { searchPublicContent } = await import("@/lib/public-search");

    await expect(searchPublicContent("ai", "en")).resolves.toEqual([]);
    expect(dataReads.toolFindMany).not.toHaveBeenCalled();
    expect(dataReads.tutorialFindMany).not.toHaveBeenCalled();
    expect(dataReads.newsArticleFindMany).not.toHaveBeenCalled();
    expect(dataReads.forumPostFindMany).not.toHaveBeenCalled();
    expect(dataReads.trendSummaries).not.toHaveBeenCalled();
  });

  it.each(dbFreePageCases)(
    "renders a safe DB-free $locale search state for $searchParams",
    async ({ locale, searchParams, expectedText }) => {
      const { generateSearchPageMetadata, SearchPageShell } = await import(
        "@/app/search/page-shell"
      );

      const html = renderToStaticMarkup(
        await SearchPageShell({
          searchParams: Promise.resolve(searchParams),
          forceLocale: locale,
        }),
      );
      const metadata = generateSearchPageMetadata(locale);

      expect(html).toContain('data-content-status="UNVERIFIED"');
      expect(html).toContain("UNVERIFIED");
      expect(html).toContain(expectedText);
      expect(html).not.toContain("public-search-result cursor-target");
      expect(html).not.toContain("ItemList");
      expect(metadata.robots).toEqual({ index: false, follow: true });
      expect(String(metadata.description)).toContain(
        locale === "en"
          ? "not available in this local preview"
          : "本地预览不提供公开搜索内容",
      );
      expect(dataReads.toolFindMany).not.toHaveBeenCalled();
      expect(dataReads.tutorialFindMany).not.toHaveBeenCalled();
      expect(dataReads.newsArticleFindMany).not.toHaveBeenCalled();
      expect(dataReads.trendSummaries).not.toHaveBeenCalled();
    },
  );

  it("preserves configured multi-source search reads", async () => {
    process.env.DATABASE_URL = "postgresql://configured.invalid/enhe";
    const { searchPublicContent } = await import("@/lib/public-search");

    await expect(searchPublicContent("ai", "en")).resolves.toEqual([]);
    expect(dataReads.toolFindMany).toHaveBeenCalledOnce();
    expect(dataReads.tutorialFindMany).toHaveBeenCalledOnce();
    expect(dataReads.newsArticleFindMany).toHaveBeenCalledOnce();
    expect(dataReads.forumPostFindMany).toHaveBeenCalledOnce();
    expect(dataReads.trendSummaries).toHaveBeenCalledOnce();
  });

  it.each(["zh", "en"] as const)("pages all %s results with localized links, counts and escaped queries", async (locale) => {
    process.env.DATABASE_URL = "postgresql://configured.invalid/enhe";
    const { SearchPageShell, generateSearchPageMetadata, getSearchLanguageHrefs } = await import("@/app/search/page-shell");
    const prefix = locale === "en" ? "/en" : "";
    dataReads.forumPostFindMany.mockResolvedValue(Array.from({ length: 61 }, (_, index) => ({
      id: "topic-" + index, title: "AI + B " + index, category: "question", isMemberOnly: false,
    })));
    const render = async (page: string) => renderToStaticMarkup(await SearchPageShell({
      searchParams: Promise.resolve({ q: "AI + B", page }), forceLocale: locale,
    }));
    const first = await render("-1");
    expect(first.match(/public-search-result cursor-target/g)).toHaveLength(30);
    expect(first).toContain(locale === "en" ? "61 public results" : "找到 61 条公开内容");
    expect(first).not.toContain('rel="prev"');
    expect(first).toContain(prefix + "/search?q=AI+%2B+B&amp;page=2");
    const middle = await render("2");
    expect(middle).toContain('rel="prev"');
    expect(middle).toContain('rel="next"');
    expect(middle).toContain(prefix + "/forum/topic-30");
    expect(middle).not.toContain("/forum/topic-29");
    const last = await render("999");
    expect(last.match(/public-search-result cursor-target/g)).toHaveLength(1);
    expect(last).toContain(prefix + "/forum/topic-60");
    expect(last).not.toContain('rel="next"');
    expect(generateSearchPageMetadata(locale).robots).toEqual({ index: false, follow: true });
    expect(getSearchLanguageHrefs({ q: "AI + B", page: "2" })).toEqual({
      zh: "/search?q=AI+%2B+B&page=2", en: "/en/search?q=AI+%2B+B&page=2",
    });
  });

  it("only lists one result for duplicate articles with the same permanent destination", async () => {
    process.env.DATABASE_URL = "postgresql://configured.invalid/enhe";
    const { searchPublicContent } = await import("@/lib/public-search");
    dataReads.newsArticleFindMany.mockResolvedValue(["anolisa-ai-2", "anolisa-ai", "github-copilot-cli-ai", "github-copilot-cli-ai-2"]
      .map(slug => ({ id: slug, slug, title: "AI 资讯", summary: "简介" })));
    const results = await searchPublicContent("AI", "zh");
    expect(results.map(result => result.id)).toEqual(["news-anolisa-ai", "news-github-copilot-cli-ai"]);
  });

  it("keeps distinct article paths, deduplicates by course, and includes older trend pages", async () => {
    process.env.DATABASE_URL = "postgresql://configured.invalid/enhe";
    const { searchPublicContent } = await import("@/lib/public-search");
    const slugs = ["ai-3", "how-to-choose-ai-tool-website", "ai-7-2", "ai-7"];
    dataReads.newsArticleFindMany.mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({
      id: String(i), slug: slugs[i] ?? "sample-article-" + i, title: "AI 资讯", summary: "简介",
    })));
    dataReads.tutorialFindMany.mockResolvedValue(Array.from({ length: 36 }, (_, i) => ({
      id: String(i), title: "AI 课程", tool: {
        id: String(i % 18), slug: "course-" + (i % 18), name: "AI 教程", type: "skill_learning",
      },
    })));
    const trends = Array.from({ length: 61 }, (_, i) => ({
      id: String(i), slug: "daily-" + i, title: "AI 趋势", publicHighlights: [],
    }));
    dataReads.trendSummaries.mockResolvedValueOnce(trends.slice(0, 60)).mockResolvedValueOnce(trends.slice(60));
    const results = await searchPublicContent("AI", "zh");
    expect(dataReads.newsArticleFindMany.mock.calls[0][0].take).toBeUndefined();
    expect(dataReads.tutorialFindMany.mock.calls[0][0].take).toBeUndefined();
    expect(dataReads.trendSummaries).toHaveBeenLastCalledWith(60, 60);
    expect(results).toHaveLength(12 + 18 + 61);
    expect(results.filter((result) => result.type === "news").slice(0, 4).map((result) => result.href)).toEqual([
      "/ai-news/local-ai-deployment-hardware-guide", "/ai-news/how-to-choose-ai-tool-website",
      "/ai-news/ai-agent-read-only-audit-workflow", "/ai-news/ai-7",
    ]);
    expect(results.at(-1)?.id).toBe("trend-60");
  });
});
