import { isEnglishNewsArticleIndexable } from "@/lib/ai-news";
import {
  buildLocalizedNewsSummary,
  buildLocalizedNewsTitle,
} from "@/lib/ai-news-localization";
import {
  getAiTrendBriefingSummaries,
  localizeAiTrendBriefingView,
} from "@/lib/ai-trends";
import { prisma } from "@/lib/db";
import type { Locale } from "@/lib/dictionaries";
import { getForumCategoryLabel } from "@/lib/forum-rules";
import {
  buildCanonicalAiNewsPath,
  buildCanonicalToolPath,
  getCanonicalAiNewsSlug,
} from "@/lib/public-slugs";
import { buildLocalePath } from "@/lib/seo";
import {
  buildLocalizedToolSummary,
  isPublicToolVisibleInLocale,
  resolveLocalizedToolIdentity,
  shouldIndexEnglishToolPage,
} from "@/lib/tool-localization";
import type { Prisma } from "@prisma/client";

export type PublicSearchResultType =
  | "tool"
  | "software"
  | "online"
  | "ai_skill"
  | "ai_workflow"
  | "ai_model"
  | "comfyui_workflow"
  | "news"
  | "forum"
  | "trend"
  | "tutorial"
  | "brand";

export type PublicSearchResult = {
  id: string;
  type: PublicSearchResultType;
  title: string;
  excerpt: string;
  href: string;
};

export function mapPublicToolSearchType(
  type: string,
): Extract<PublicSearchResultType, "tool" | "software" | "online" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow"> {
  if (type === "software" || type === "online" || type === "ai_skill" || type === "ai_workflow" || type === "ai_model" || type === "comfyui_workflow") {
    return type;
  }
  return "tool";
}

export function normalizePublicSearchQuery(value: unknown) {
  return String(value ?? "").normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
}

function searchTerms(query: string) {
  return Array.from(new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])).slice(0, 8);
}

function literalMatch(query: string) {
  return { contains: query.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

function matchingProductFields(query: string): Prisma.ToolWhereInput[] {
  const term = literalMatch(query);
  return [
    { slug: term }, { name: term }, { englishName: term },
    { shortDescription: term }, { content: term },
    { category: { is: { name: term } } },
  ];
}

export function buildPublicToolSearchWhere(query: string): Prisma.ToolWhereInput {
  const terms = searchTerms(query);
  const exact = matchingProductFields(query);
  return {
    status: "published",
    type: { not: "skill_learning" },
    OR: terms.length < 2 ? exact : [
      ...exact,
      ...matchingProductFields(terms.join("")),
      { AND: terms.map((term) => ({ OR: matchingProductFields(term) })) },
    ],
  };
}

function productMatchRank(tool: { name: string; englishName: string | null; slug: string }, query: string) {
  const terms = searchTerms(query).map((term) => term.toLowerCase());
  const names = [tool.name, tool.englishName ?? "", tool.slug].map((name) =>
    name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""),
  );
  const phrase = terms.join("");
  if (phrase && names.includes(phrase)) return 0;
  if (phrase && names.some((name) => name.includes(phrase))) return 1;
  return terms.length && terms.every((term) => names.some((name) => name.includes(term))) ? 2 : 3;
}

function toPlainExcerpt(value: string | null | undefined, fallback: string) {
  const normalized = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  const excerpt = normalized || fallback;
  return excerpt.length > 180 ? `${excerpt.slice(0, 177).trimEnd()}...` : excerpt;
}

export function buildBrandSearchResult(
  rawQuery: unknown,
  locale: Locale,
): PublicSearchResult | null {
  const query = normalizePublicSearchQuery(rawQuery).toLowerCase();
  if (!query || (!query.includes("enhe") && !query.includes("恩禾"))) {
    return null;
  }

  return {
    id: "brand-enhe-ai",
    type: "brand",
    title: locale === "en" ? "About ENHE AI" : "关于恩禾 ENHE AI",
    excerpt:
      locale === "en"
        ? "Learn about ENHE AI, its public services, contact details, and operating principles."
        : "了解恩禾 ENHE AI 的公开服务、联系方式与运营原则。",
    href: buildLocalePath("/about", locale),
  };
}

async function searchTools(query: string, locale: Locale) {
  const tools = await prisma.tool.findMany({
    where: buildPublicToolSearchWhere(query),
    select: {
      id: true,
      slug: true,
      name: true,
      englishName: true,
      shortDescription: true,
      content: true,
      type: true,
      category: { select: { name: true } },
    },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }, { id: "asc" }],
  });

  return tools
    .filter((tool) => isPublicToolVisibleInLocale({ ...tool, categoryName: tool.category?.name }, locale))
    .sort((left, right) => productMatchRank(left, query) - productMatchRank(right, query))
    .map((tool): PublicSearchResult => {
      const localizationInput = {
        ...tool,
        categoryName: tool.category?.name,
      };
      return {
        id: `tool-${tool.id}`,
        type: mapPublicToolSearchType(tool.type),
        title: resolveLocalizedToolIdentity(tool, locale).primaryName,
        excerpt: toPlainExcerpt(
          buildLocalizedToolSummary(localizationInput, locale),
          locale === "en"
            ? "View this published AI tool."
            : "查看这款已发布的 AI 工具。",
        ),
        href: buildCanonicalToolPath(tool, locale),
      };
    });
}

async function searchTutorials(query: string, locale: Locale) {
  const term = literalMatch(query);
  const tutorials = await prisma.tutorial.findMany({
    where: {
      status: "active",
      tool: { status: "published", type: "skill_learning" },
      OR: [
        { title: term }, { content: term }, { notes: term }, { commonErrors: term },
        { tool: { name: term } }, { tool: { englishName: term } },
        { tool: { shortDescription: term } },
      ],
    },
    select: {
      id: true,
      title: true,
      tool: {
        select: {
          id: true,
          slug: true,
          name: true,
          englishName: true,
          shortDescription: true,
          content: locale === "en",
          type: true,
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }, { id: "asc" }],
  });

  const seenToolIds = new Set<string>();
  const results: PublicSearchResult[] = [];
  for (const tutorial of tutorials) {
    if (seenToolIds.has(tutorial.tool.id)) continue;
    if (locale === "en" && !shouldIndexEnglishToolPage(tutorial.tool)) continue;

    seenToolIds.add(tutorial.tool.id);
    results.push({
      id: `tutorial-${tutorial.id}`,
      type: "tutorial",
      title: resolveLocalizedToolIdentity(tutorial.tool, locale).primaryName,
      excerpt: toPlainExcerpt(
        locale === "zh"
          ? tutorial.title
          : buildLocalizedToolSummary(tutorial.tool, locale),
        locale === "en" ? "Open this practical AI tutorial." : "打开这篇 AI 实战教程。",
      ),
      href: buildCanonicalToolPath(tutorial.tool, locale),
    });
  }

  return results;
}

async function searchNews(query: string, locale: Locale) {
  const isEnglish = locale === "en";
  const term = literalMatch(query);
  const articles = await prisma.newsArticle.findMany({
    where: {
      status: "published",
      OR: isEnglish
        ? [
            { englishTitle: term }, { englishSummary: term }, { englishDescription: term },
            { englishKeywords: term }, { englishContent: term },
          ]
        : [
            { title: term }, { subtitle: term }, { summary: term },
            { description: term }, { keywords: term }, { content: term },
          ],
    },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      englishTitle: true,
      englishSummary: true,
      englishDescription: true,
      englishContent: isEnglish,
    },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }, { id: "asc" }],
  });

  // Preserve ranking, but prefer the destination article over an old redirect alias.
  const bySlug = new Map<string, (typeof articles)[number]>();
  for (const article of articles) {
    if (isEnglish && !isEnglishNewsArticleIndexable(article)) continue;
    const slug = getCanonicalAiNewsSlug(article);
    if (!bySlug.has(slug) || article.slug === slug) bySlug.set(slug, article);
  }
  return Array.from(bySlug, ([slug, article]): PublicSearchResult => ({
      id: `news-${article.id}`,
      type: "news",
      title: buildLocalizedNewsTitle(article, locale),
      excerpt: toPlainExcerpt(
        buildLocalizedNewsSummary(article, locale),
        locale === "en" ? "Read this published AI news article." : "阅读这篇已发布的 AI 资讯。",
      ),
      href: buildCanonicalAiNewsPath({ ...article, slug }, locale),
    }));
}

async function searchTrends(query: string, locale: Locale) {
  const normalizedQuery = query.toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN");
  const batchSize = 60;
  const briefings = [];
  for (let skip = 0; ; skip += batchSize) {
    const batch = await getAiTrendBriefingSummaries(batchSize, skip);
    briefings.push(...batch);
    if (batch.length < batchSize) break;
  }

  return briefings
    .map((briefing) => localizeAiTrendBriefingView(briefing, locale))
    .filter((briefing) =>
      [
        briefing.title,
        briefing.summary,
        briefing.coreConclusion,
        ...briefing.publicHighlights,
      ]
        .join(" ")
        .toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN")
        .includes(normalizedQuery),
    )
    .map((briefing): PublicSearchResult => ({
      id: `trend-${briefing.id}`,
      type: "trend",
      title: briefing.title,
      excerpt: toPlainExcerpt(
        briefing.summary || briefing.coreConclusion,
        locale === "en" ? "Read this published AI trend briefing." : "阅读这篇已发布的 AI 趋势简报。",
      ),
      href: buildLocalePath(`/ai-trends/daily/${briefing.slug}`, locale),
    }));
}

async function searchForum(query: string, locale: Locale) {
  // Only public titles are searchable. Never read post bodies or download targets here.
  const posts = await prisma.forumPost.findMany({
    where: { status: "approved", title: literalMatch(query) },
    select: { id: true, title: true, category: true, isMemberOnly: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  return posts.map((post): PublicSearchResult => ({
    id: "forum-" + post.id,
    type: "forum",
    title: post.title,
    excerpt: getForumCategoryLabel(post.category, locale) + (post.isMemberOnly
      ? locale === "en" ? " · VIP downloads" : " · VIP 下载"
      : ""),
    href: buildLocalePath("/forum/" + encodeURIComponent(post.id), locale),
  }));
}

export async function searchPublicContent(
  rawQuery: unknown,
  locale: Locale,
): Promise<PublicSearchResult[]> {
  const query = normalizePublicSearchQuery(rawQuery);
  if (!query) return [];
  if (!process.env.DATABASE_URL?.trim()) return [];

  const groups = await Promise.all([
    searchTools(query, locale),
    searchForum(query, locale),
    searchNews(query, locale),
    searchTrends(query, locale),
    searchTutorials(query, locale),
  ]);
  const brand = buildBrandSearchResult(query, locale);

  // Alternate sources while preserving each source's own ranking across page boundaries.
  const results = brand ? [brand] : [];
  const rounds = Math.max(...groups.map((group) => group.length));
  for (let i = 0; i < rounds; i++) {
    for (const group of groups) {
      if (group[i]) results.push(group[i]);
    }
  }
  return results;
}
