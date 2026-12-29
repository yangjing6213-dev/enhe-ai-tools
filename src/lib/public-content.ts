import { stripNumericSlugSuffix } from "@/lib/legacy-path-cleanup";
import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import {
  buildAiNewsKeywordCloud,
  buildAiNewsTopicCollections,
  defaultAiNewsExternalSeoProvider,
  normalizeAiNewsKeyword,
  type AiNewsKeywordCandidate,
  type AiNewsKeywordInterventionRule,
} from "@/lib/ai-news-discovery";
import { isEnglishNewsArticleIndexable } from "@/lib/ai-news";
import { resolveLocalizedNewsTagName } from "@/lib/ai-news-localization";
import { prisma } from "@/lib/db";
import { getRecordedDeliveryResponses } from "@/lib/product-delivery-metrics";
import { CATALOG_FEATURE_LIMIT, shouldShowDefaultModels } from "@/lib/catalog-featured";
import {
  getCanonicalAiNewsSlug,
  getCanonicalToolSlug,
} from "@/lib/public-slugs";
import { classifyCourseFormat } from "@/lib/tool-card-highlights";
import { parseVirtualToolCategoryId } from "@/lib/tool-category-groups";

const publicContentRevalidate = 300;

export const publicNewsTagLimit = 48;

export function filterPublicNewsTags<
  T extends { slug: string; name: string },
>(tags: readonly T[], locale: "zh" | "en"): T[] {
  if (locale === "zh") return tags.slice(0, publicNewsTagLimit);

  const seenNames = new Set<string>();
  const result: T[] = [];

  for (const tag of tags) {
    const normalizedName = tag.name.replace(/\s+/g, " ").trim();
    const localizedName =
      resolveLocalizedNewsTagName(normalizedName, "en") ||
      (!/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/u.test(normalizedName) &&
      /[A-Za-z]/.test(normalizedName)
        ? normalizedName
        : "");
    const normalizedKey = localizedName.toLowerCase();

    if (
      !localizedName ||
      /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/u.test(localizedName) ||
      seenNames.has(normalizedKey)
    ) {
      continue;
    }

    seenNames.add(normalizedKey);
    result.push({ ...tag, name: localizedName });
    if (result.length === publicNewsTagLimit) break;
  }

  return result;
}

type PublicToolType = "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";

const publicSoftwareCatalogWhere = {
  status: "published",
  type: "software",
} satisfies Prisma.ToolWhereInput;

export type PublicNewsListingFilters = {
  q?: string;
  category?: string;
  tag?: string;
  sort?: "latest" | "hot" | "featured";
  skip?: number;
  take?: number;
  locale?: "zh" | "en";
};

type PublicSlugMatch = {
  id: string;
  slug: string;
  canonicalSlug: string;
};

function isRecoverablePublicReadError(error: unknown) {
  if (!(error instanceof Error)) return false;

  const errorWithCode = error as Error & { code?: unknown };
  const code = typeof errorWithCode.code === "string" ? errorWithCode.code : "";
  const message = error.message;

  return (
    code === "P1001" ||
    /Can't reach database server/i.test(message) ||
    /ECONNREFUSED/i.test(message)
  );
}

function buildToolCategoryWhere(categoryId?: string): Prisma.ToolWhereInput {
  const categoryName = parseVirtualToolCategoryId(categoryId);
  if (categoryName) {
    return { category: { is: { name: categoryName } } };
  }

  return categoryId ? { categoryId } : {};
}

const getCachedHomeRecommendedTools = unstable_cache(
  async () => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }

    try {
      return await prisma.tool.findMany({
        where: { status: "published" },
        include: {
          category: true,
          priceSpecs: {
            where: { status: "active" },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: [
          { isHomeRecommended: "desc" },
          { sortOrder: "asc" },
          { createdAt: "desc" },
        ],
        take: 6,
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) {
        return [];
      }

      throw error;
    }
  },
  ["public-home-recommended-tools"],
  {
    revalidate: publicContentRevalidate,
    tags: ["public-home", "public-tools"],
  },
);

const getCachedPublicToolListing = unstable_cache(
  async (
    type: PublicToolType,
    categoryId?: string,
    keyword?: string,
    paid?: string,
    sort?: string,
  ) => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }

    try {
      const tools = await prisma.tool.findMany({
        where: {
          type,
          status: "published",
          ...(type === "skill_learning"
            ? { tutorials: { some: { status: "active" } } }
            : {}),
          ...buildToolCategoryWhere(categoryId),
          ...((type === "software" || type === "ai_skill" || type === "ai_workflow" || type === "ai_model" || type === "comfyui_workflow") && paid === "paid"
            ? { isDownloadPaid: true }
            : (type === "software" || type === "ai_skill" || type === "ai_workflow" || type === "ai_model" || type === "comfyui_workflow") && paid === "free"
              ? { isDownloadPaid: false }
              : {}),
          ...(keyword
            ? {
                OR: [
                  { name: { contains: keyword, mode: "insensitive" } },
                  { englishName: { contains: keyword, mode: "insensitive" } },
                  {
                    shortDescription: {
                      contains: keyword,
                      mode: "insensitive",
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          tutorials: type === "skill_learning" ? {
            where: { status: "active" },
            select: { content: true, imageUrl: true, videoUrl: true },
          } : false,
          category: true,
          priceSpecs: {
            where: { status: "active" },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy:
          type === "software" || type === "ai_skill" || type === "ai_workflow" || type === "ai_model" || type === "comfyui_workflow"
            ? sort === "hot"
              ? { downloadCount: "desc" }
              : { createdAt: "desc" }
            : sort === "hot"
              ? { usageCount: "desc" }
              : { createdAt: "desc" },
      });
      return tools.map(({ tutorials, ...tool }) => tutorials
        ? { ...tool, courseFormat: classifyCourseFormat(tutorials) }
        : tool);
    } catch (error) {
      if (isRecoverablePublicReadError(error)) {
        return [];
      }

      throw error;
    }
  },
  ["public-tool-listing"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicSoftwareCatalogRows = unstable_cache(
  async (type: "software" | "ai_model" | "comfyui_workflow" = "software") => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }

    const rows = await prisma.tool.findMany({
        where: { ...publicSoftwareCatalogWhere, type },
        select: {
          id: true,
          slug: true,
          name: true,
          englishName: true,
          type: true,
          shortDescription: true,
          valueProposition: true,
          englishValueProposition: true,
          content: true,
          coverImage: true,
          isDownloadPaid: true,
          isMemberOnly: true,
          downloadPrice: true,
          isHomeRecommended: true,
          securityReviewedAt: true,
          supportedAgents: true,
          usageCount: true,
          sortOrder: true,
          createdAt: true,
          updatedAt: true,
          category: { select: { name: true } },
          priceSpecs: {
            where: { status: "active" },
            select: { price: true, status: true, sortOrder: true },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: [
          { sortOrder: "asc" },
          { createdAt: "desc" },
          { id: "asc" },
        ],
    });
    const [counts, automatic] = await Promise.all([
      getRecordedDeliveryResponses(rows.map(({ id }) => id)),
      type === "ai_model" && shouldShowDefaultModels(prisma, rows),
    ]);
    return rows.map((row, index) => ({
      ...row,
      ...(automatic ? { isHomeRecommended: index < CATALOG_FEATURE_LIMIT } : {}),
      downloadCount: counts.get(row.id) ?? 0,
    }));
  },
  ["public-software-catalog-delivery-rows-v2"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicSoftwareCatalogCovers = unstable_cache(
  async () =>
    prisma.tool.findMany({
      where: {
        status: "published",
        type: { in: ["software", "ai_skill", "ai_model", "comfyui_workflow"] },
      },
      select: { id: true, coverImage: true },
    }),
  ["public-software-catalog-covers-v2"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicToolsByCategoryNames = unstable_cache(
  async (categoryNames: string[]) => {
    const normalizedCategoryNames = categoryNames
      .map((name) => name.trim())
      .filter(Boolean);

    if (!normalizedCategoryNames.length || !process.env.DATABASE_URL?.trim()) {
      return [];
    }

    try {
      return await prisma.tool.findMany({
        where: {
          status: "published",
          category: {
            is: {
              name: { in: normalizedCategoryNames },
              status: "active",
            },
          },
        },
        include: {
          category: true,
          priceSpecs: {
            where: { status: "active" },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) {
        return [];
      }

      throw error;
    }
  },
  ["public-product-path-tools"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicTutorials = unstable_cache(
  async () => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }

    try {
      return await prisma.tutorial.findMany({
        where: { status: "active", tool: { status: "published" } },
        include: { tool: true },
        orderBy: { sortOrder: "asc" },
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) {
        return [];
      }

      throw error;
    }
  },
  ["public-tutorials"],
  { revalidate: publicContentRevalidate, tags: ["public-tutorials"] },
);

const getCachedPublicToolCategories = unstable_cache(
  async (type: PublicToolType) => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }

    try {
      return await prisma.toolCategory.findMany({
        where: { type, status: "active" },
        orderBy: { sortOrder: "asc" },
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) {
        return [];
      }

      throw error;
    }
  },
  ["public-tool-categories"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicLegalPages = unstable_cache(
  async (locale: "zh" | "en", slug: string) => {
    const { getLegalPage } = await import("@/lib/legal");
    return getLegalPage(slug, locale);
  },
  ["public-legal-pages"],
  { revalidate: publicContentRevalidate, tags: ["public-legal-pages"] },
);

function buildNewsWhere(
  filters: PublicNewsListingFilters,
): Prisma.NewsArticleWhereInput {
  const keyword = filters.q?.trim();

  return {
    status: "published",
    ...(filters.category ? { categoryId: filters.category } : {}),
    ...(filters.tag
      ? { tagLinks: { some: { tag: { slug: filters.tag } } } }
      : {}),
    ...(keyword
      ? {
          OR: [
            { title: { contains: keyword, mode: "insensitive" } },
            { subtitle: { contains: keyword, mode: "insensitive" } },
            { summary: { contains: keyword, mode: "insensitive" } },
            { description: { contains: keyword, mode: "insensitive" } },
            { keywords: { contains: keyword, mode: "insensitive" } },
            {
              tagLinks: {
                some: {
                  tag: { name: { contains: keyword, mode: "insensitive" } },
                },
              },
            },
          ],
        }
      : {}),
  };
}

const getCachedPublicNewsListing = unstable_cache(
  async (filters: PublicNewsListingFilters) => {
    try {
      const where = buildNewsWhere(filters);
      const orderBy: Prisma.NewsArticleOrderByWithRelationInput[] =
        filters.sort === "hot"
          ? [{ viewCount: "desc" }, { publishedAt: "desc" }, { id: "asc" }]
          : filters.sort === "featured"
            ? [
                { isPinned: "desc" },
                { isFeatured: "desc" },
                { sortOrder: "asc" },
                { publishedAt: "desc" },
                { id: "asc" },
              ]
            : [{ isPinned: "desc" }, { publishedAt: "desc" }, { id: "asc" }];
      const candidateArticles = await prisma.newsArticle.findMany({
        where,
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          description: true,
          keywords: true,
          content: true,
          englishTitle: true,
          englishSummary: true,
          englishDescription: true,
          englishKeywords: true,
          englishContent: true,
          coverImage: true,
          publishedAt: true,
          createdAt: true,
          readingTime: true,
          viewCount: true,
          isPinned: true,
          categoryId: true,
          category: { select: { id: true, name: true } },
          tagLinks: {
            select: { tag: { select: { id: true, name: true, slug: true } } },
          },
          externalSources: {
            select: { id: true },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            take: 1,
          },
        },
        orderBy,
      });
      const visibleArticles =
        filters.locale === "en"
          ? candidateArticles.filter(isEnglishNewsArticleIndexable)
          : candidateArticles;
      const articles: typeof candidateArticles = [];
      const duplicatePositions = new Map<string, number>();

      for (const article of visibleArticles) {
        // Compare full editorial content; equal titles alone are not duplicates.
        const duplicateKey =
          article.title?.trim() && article.content?.trim()
            ? JSON.stringify([
                article.title.trim(),
                article.summary?.trim(),
                article.content.trim(),
                article.englishTitle?.trim() || "",
                article.englishSummary?.trim() || "",
                article.englishContent?.trim() || "",
                article.categoryId ?? "",
                (article.tagLinks ?? []).map(({ tag }) => tag.id).sort(),
              ])
            : article.id;
        const position = duplicatePositions.get(duplicateKey);
        if (position === undefined) {
          duplicatePositions.set(duplicateKey, articles.length);
          articles.push(article);
        } else if (
          /-\d+$/.test(articles[position].slug) &&
          !/-\d+$/.test(article.slug)
        ) {
          articles[position] = article;
        }
      }

      // Listing cards do not need full bodies. Keep the shared snapshot below
      // Next's cache item limit and leave article content to the detail query.
      return articles.map(({ content, englishContent, ...article }) => {
        void content;
        void englishContent;
        return article;
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error))
        return [];
      throw error;
    }
  },
  ["public-news-listing"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

const getCachedPublicNewsCategories = unstable_cache(
  async () => {
    try {
      return await prisma.newsCategory.findMany({
        where: { status: "active" },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) return [];
      throw error;
    }
  },
  ["public-news-categories"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

const getCachedPublicNewsTags = unstable_cache(
  async () => {
    try {
      return await prisma.newsTag.findMany({
        where: { status: "active" },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) return [];
      throw error;
    }
  },
  ["public-news-tags"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

const getCachedPublicNewsArticleBySlug = unstable_cache(
  async (slug: string) => {
    try {
      return await prisma.newsArticle.findFirst({
        where: { slug, status: "published" },
        include: {
          category: true,
          tagLinks: { include: { tag: true } },
          externalSources: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
      });
    } catch (error) {
      if (isRecoverablePublicReadError(error)) return null;
      throw error;
    }
  },
  ["public-news-article-by-slug"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

export const getCachedPublicToolSlugIndex = unstable_cache(
  async () => {
    try {
      const tools = await prisma.tool.findMany({
        where: { status: "published" },
        select: { id: true, slug: true, name: true, englishName: true },
      });

      return tools.map((tool) => ({
        id: tool.id,
        slug: tool.slug,
        canonicalSlug: getCanonicalToolSlug(tool),
      }));
    } catch (error) {
      if (isRecoverablePublicReadError(error)) return [];
      throw error;
    }
  },
  ["public-tool-slug-index"],
  { revalidate: publicContentRevalidate, tags: ["public-tools"] },
);

const getCachedPublicNewsSlugIndex = unstable_cache(
  async () => {
    try {
      const articles = await prisma.newsArticle.findMany({
        where: { status: "published" },
        select: { id: true, slug: true, title: true, englishTitle: true },
      });

      return articles.map((article) => ({
        id: article.id,
        slug: article.slug,
        canonicalSlug: getCanonicalAiNewsSlug(article),
      }));
    } catch (error) {
      if (isRecoverablePublicReadError(error)) return [];
      throw error;
    }
  },
  ["public-news-slug-index-v2"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

function findSlugMatch(items: PublicSlugMatch[], requestedSlug: string) {
  const exact =
    items.find((item) => item.slug === requestedSlug) ??
    items.find((item) => item.canonicalSlug === requestedSlug);
  if (exact) return exact;
  // Legacy duplicate-suffix variants (e.g. adobe-creative-agent-ai-0) resolve
  // to the base slug when it exists; the detail page then 308s to canonical.
  const stripped = stripNumericSlugSuffix(requestedSlug);
  if (stripped === requestedSlug) return null;
  return (
    items.find((item) => item.slug === stripped) ??
    items.find((item) => item.canonicalSlug === stripped) ??
    null
  );
}

function splitNewsKeywordList(value: string | null | undefined) {
  return String(value ?? "")
    .split(/[,\n，、|]/)
    .map((item) => normalizeAiNewsKeyword(item))
    .filter((item): item is string => Boolean(item));
}

function getArticleHeat(article: {
  viewCount: number;
  isPinned: boolean;
  isFeatured: boolean;
  publishedAt: Date | null;
  createdAt: Date;
}) {
  const publishedTime = article.publishedAt ?? article.createdAt;
  const freshnessDays = Math.max(
    0,
    Math.floor((Date.now() - publishedTime.getTime()) / 86400000),
  );
  return {
    totalHeat:
      article.viewCount +
      (article.isPinned ? 20 : 0) +
      (article.isFeatured ? 10 : 0),
    freshnessDays,
  };
}

function buildKeywordCandidatesFromArticles(
  locale: "zh" | "en",
  articles: Array<{
    keywords: string | null;
    seoKeywords: string | null;
    englishKeywords: string | null;
    englishSeoKeywords: string | null;
    viewCount: number;
    isPinned: boolean;
    isFeatured: boolean;
    publishedAt: Date | null;
    createdAt: Date;
    tagLinks: Array<{ tag: { name: string } }>;
  }>,
) {
  const candidates = new Map<string, AiNewsKeywordCandidate>();
  const tagFallbacks = new Map<string, AiNewsKeywordCandidate>();

  for (const article of articles) {
    const { totalHeat, freshnessDays } = getArticleHeat(article);
    const keywordValues =
      locale === "en"
        ? [
            ...splitNewsKeywordList(article.englishKeywords),
            ...splitNewsKeywordList(article.englishSeoKeywords),
          ]
        : [
            ...splitNewsKeywordList(article.keywords),
            ...splitNewsKeywordList(article.seoKeywords),
          ];
    const seenKeywords = new Set<string>();

    for (const keyword of keywordValues) {
      const current = candidates.get(keyword);
      const next: AiNewsKeywordCandidate = current
        ? {
            keyword,
            articleCount:
              current.articleCount + (seenKeywords.has(keyword) ? 0 : 1),
            searchCount30d: current.searchCount30d,
            totalHeat: current.totalHeat + totalHeat,
            freshnessDays: Math.min(current.freshnessDays, freshnessDays),
            tagHits: current.tagHits,
            keywordFieldHits: current.keywordFieldHits + 1,
          }
        : {
            keyword,
            articleCount: 1,
            searchCount30d: 0,
            totalHeat,
            freshnessDays,
            tagHits: 0,
            keywordFieldHits: 1,
          };

      candidates.set(keyword, next);
      seenKeywords.add(keyword);
    }

    const seenTags = new Set<string>();
    for (const tagLink of article.tagLinks) {
      const keyword = normalizeAiNewsKeyword(tagLink.tag.name);
      if (!keyword) continue;

      const current = candidates.get(keyword);
      const next: AiNewsKeywordCandidate = current
        ? {
            keyword,
            articleCount:
              current.articleCount + (seenTags.has(keyword) ? 0 : 1),
            searchCount30d: current.searchCount30d,
            totalHeat: current.totalHeat + totalHeat,
            freshnessDays: Math.min(current.freshnessDays, freshnessDays),
            tagHits: current.tagHits + 1,
            keywordFieldHits: current.keywordFieldHits,
          }
        : {
            keyword,
            articleCount: 1,
            searchCount30d: 0,
            totalHeat,
            freshnessDays,
            tagHits: 1,
            keywordFieldHits: 0,
          };

      const fallbackCurrent = tagFallbacks.get(keyword);
      const fallbackNext: AiNewsKeywordCandidate = fallbackCurrent
        ? {
            keyword,
            articleCount:
              fallbackCurrent.articleCount + (seenTags.has(keyword) ? 0 : 1),
            searchCount30d: fallbackCurrent.searchCount30d,
            totalHeat: fallbackCurrent.totalHeat + totalHeat,
            freshnessDays: Math.min(
              fallbackCurrent.freshnessDays,
              freshnessDays,
            ),
            tagHits: fallbackCurrent.tagHits + 1,
            keywordFieldHits: fallbackCurrent.keywordFieldHits,
          }
        : {
            keyword,
            articleCount: 1,
            searchCount30d: 0,
            totalHeat,
            freshnessDays,
            tagHits: 1,
            keywordFieldHits: 0,
          };

      candidates.set(keyword, next);
      tagFallbacks.set(keyword, fallbackNext);
      seenTags.add(keyword);
    }
  }

  return {
    candidates: Array.from(candidates.values()),
    tagFallbacks: Array.from(tagFallbacks.values()),
  };
}

function mergeSearchSignalsIntoCandidates(
  candidates: AiNewsKeywordCandidate[],
  searchQueries: string[],
) {
  const map = new Map(
    candidates.map((candidate) => [candidate.keyword, { ...candidate }]),
  );

  for (const rawQuery of searchQueries) {
    const keyword = normalizeAiNewsKeyword(rawQuery);
    if (!keyword) continue;

    const current = map.get(keyword);
    if (!current) {
      map.set(keyword, {
        keyword,
        articleCount: 0,
        searchCount30d: 1,
        totalHeat: 0,
        freshnessDays: 30,
        tagHits: 0,
        keywordFieldHits: 0,
      });
      continue;
    }

    current.searchCount30d += 1;
    map.set(keyword, current);
  }

  return Array.from(map.values());
}

function normalizeKeywordInterventions(
  locale: "zh" | "en",
  rows: Array<{
    keyword: string;
    locale: string;
    isPinned: boolean;
    isHidden: boolean;
    displayName: string | null;
    weightBoost: number;
  }>,
) {
  return rows
    .filter((row) => row.locale === locale)
    .map(
      (row) =>
        ({
          keyword: row.keyword,
          locale,
          isPinned: row.isPinned,
          isHidden: row.isHidden,
          displayName: row.displayName,
          weightBoost: row.weightBoost,
        }) satisfies AiNewsKeywordInterventionRule,
    );
}

function isMissingKeywordInterventionTableError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { table?: unknown } };
  return (
    candidate.code === "P2021" &&
    typeof candidate.meta?.table === "string" &&
    candidate.meta.table.includes("news_keyword_interventions")
  );
}

const getCachedPublicAiNewsDiscovery = unstable_cache(
  async (locale: "zh" | "en") => {
    try {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const [articles, analyticsRows, interventionRows] = await Promise.all([
        prisma.newsArticle.findMany({
          where: { status: "published" },
          select: {
            keywords: true,
            seoKeywords: true,
            englishKeywords: true,
            englishSeoKeywords: true,
            viewCount: true,
            isPinned: true,
            isFeatured: true,
            publishedAt: true,
            createdAt: true,
            tagLinks: { select: { tag: { select: { name: true } } } },
          },
        }),
        prisma.analyticsEvent.findMany({
          where: { eventName: "search_ai_news", createdAt: { gte: since } },
          select: { metadata: true },
        }),
        prisma.newsKeywordIntervention.findMany({
          select: {
            keyword: true,
            locale: true,
            isPinned: true,
            isHidden: true,
            displayName: true,
            weightBoost: true,
          },
        }),
      ]);

      const { candidates: articleCandidates, tagFallbacks } =
        buildKeywordCandidatesFromArticles(locale, articles);
      const searchQueries = analyticsRows
        .map((row) => {
          const metadata = (row.metadata ?? {}) as Record<string, unknown>;
          return typeof metadata.query === "string" ? metadata.query : "";
        })
        .filter(Boolean);
      const mergedCandidates = mergeSearchSignalsIntoCandidates(
        articleCandidates,
        searchQueries,
      );
      const interventions = normalizeKeywordInterventions(
        locale,
        interventionRows,
      );
      const keywordCloudItems = await buildAiNewsKeywordCloud({
        locale,
        candidates: mergedCandidates,
        interventions,
        externalProvider: defaultAiNewsExternalSeoProvider,
      });
      const topicCollectionItems = buildAiNewsTopicCollections({
        locale,
        keywordItems: keywordCloudItems,
        fallbackTags: tagFallbacks.map((candidate) => ({
          keyword: candidate.keyword,
          displayName: candidate.keyword,
          score: candidate.totalHeat + candidate.tagHits * 4,
          articleCount: candidate.articleCount,
          searchCount30d: candidate.searchCount30d,
          totalHeat: candidate.totalHeat,
          isPinned: false,
        })),
      });

      return { keywordCloudItems, topicCollectionItems };
    } catch (error) {
      if (
        isRecoverablePublicReadError(error) ||
        isMissingKeywordInterventionTableError(error)
      ) {
        return { keywordCloudItems: [], topicCollectionItems: [] };
      }

      throw error;
    }
  },
  ["public-ai-news-discovery"],
  { revalidate: publicContentRevalidate, tags: ["public-news"] },
);

export async function getHomeRecommendedTools() {
  return getCachedHomeRecommendedTools();
}

export async function getPublicToolCategories(type: PublicToolType) {
  return getCachedPublicToolCategories(type);
}

export async function getPublicToolListing(
  type: PublicToolType,
  categoryId?: string,
  keyword?: string,
  paid?: string,
  sort?: string,
) {
  return getCachedPublicToolListing(type, categoryId, keyword, paid, sort);
}

export async function getPublicSoftwareCatalogRows() {
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  return getCachedPublicSoftwareCatalogRows("software");
}

export async function getPublicAiModelCatalogRows() {
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  return getCachedPublicSoftwareCatalogRows("ai_model");
}

export async function getPublicComfyUiWorkflowCatalogRows() {
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  return getCachedPublicSoftwareCatalogRows("comfyui_workflow");
}

export async function getPublicSoftwareCatalogCovers() {
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  return getCachedPublicSoftwareCatalogCovers();
}

export async function getPublicToolsByCategoryNames(categoryNames: string[]) {
  return getCachedPublicToolsByCategoryNames(categoryNames);
}

export async function getPublicTutorials() {
  return getCachedPublicTutorials();
}

export async function getPublicLegalPage(locale: "zh" | "en", slug: string) {
  return getCachedPublicLegalPages(locale, slug);
}

export async function getPublicNewsListing(filters: PublicNewsListingFilters) {
  if (!process.env.DATABASE_URL?.trim()) {
    return { articles: [], total: 0 };
  }
  // Page slices share one cached snapshot, so separate pages do not drift as
  // newly published articles enter the listing.
  const articles = await getCachedPublicNewsListing({
    q: filters.q?.trim() || undefined,
    category: filters.category || undefined,
    tag: filters.tag || undefined,
    sort: filters.sort ?? "latest",
    locale: filters.locale ?? "zh",
  });
  const skip = filters.skip ?? 0;
  const take = filters.take ?? 9;
  return { articles: articles.slice(skip, skip + take), total: articles.length };
}

export async function getPublicNewsCategories() {
  if (!process.env.DATABASE_URL?.trim()) return [];
  return getCachedPublicNewsCategories();
}

export async function getPublicNewsTags(locale: "zh" | "en" = "zh") {
  if (!process.env.DATABASE_URL?.trim()) return [];
  return filterPublicNewsTags(await getCachedPublicNewsTags(), locale);
}

export async function getPublicNewsArticleBySlug(slug: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;
  return getCachedPublicNewsArticleBySlug(slug);
}

export async function getPublicAiNewsDiscovery(locale: "zh" | "en") {
  if (!process.env.DATABASE_URL?.trim()) {
    return { keywordCloudItems: [], topicCollectionItems: [] };
  }
  return getCachedPublicAiNewsDiscovery(locale);
}

export {
  filterAiNewsTopicArticles,
  getPublicAiNewsTopic,
  getPublicAiNewsTopicSlugs,
  getPublicAiNewsTopics,
} from "@/lib/ai-news-topic-config";

export async function resolvePublicToolSlug(slug: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;
  const items = await getCachedPublicToolSlugIndex();
  return findSlugMatch(items, slug);
}

export async function resolvePublicNewsArticleSlug(slug: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;
  const items = await getCachedPublicNewsSlugIndex();
  return findSlugMatch(items, slug);
}
