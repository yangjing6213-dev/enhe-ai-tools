import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import type { Locale } from "@/lib/dictionaries";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { resolveLocalizedToolCategoryName, resolveLocalizedToolIdentity } from "@/lib/tool-localization";

export type SearchRecommendation = {
  id: string;
  title: string;
  category: string;
  href: string;
};

const getRecommendedProducts = unstable_cache(
  async () => prisma.tool.findMany({
    where: {
      status: "published",
      type: { in: ["software", "ai_skill"] },
    },
    select: {
      id: true, slug: true, name: true, englishName: true, type: true,
      category: { select: { name: true } },
    },
    orderBy: [{ isHomeRecommended: "desc" }, { sortOrder: "asc" }, { id: "asc" }],
    take: 5,
  }),
  ["public-search-recommended-products"],
  { revalidate: 300, tags: ["public-tools"] },
);

export async function getPublicSearchRecommendations(locale: Locale): Promise<SearchRecommendation[]> {
  if (!process.env.DATABASE_URL?.trim()) return [];
  try {
    const products = await getRecommendedProducts();
    return products.map((product) => ({
      id: product.id,
      title: resolveLocalizedToolIdentity(product, locale).primaryName,
      category: resolveLocalizedToolCategoryName(product.category?.name, product.type, locale),
      href: buildCanonicalToolPath(product, locale),
    }));
  } catch {
    // Recommendations are optional; a failed read must not take down public navigation.
    console.error("[header-search] Product recommendations are temporarily unavailable.");
    return [];
  }
}

export type SearchEmptyRecommendation = SearchRecommendation & {
  description: string;
  priceLabel: string;
};

export const hotSearchKeywords: Record<Locale, string[]> = {
  zh: ["locmodel", "本地部署", "AI生成视频", "开源大模型", "数字人", "GitHub镜像"],
  en: ["locmodel", "local AI", "AI video generator", "open source models", "digital human", "GitHub mirror"],
};

const getHotProducts = unstable_cache(
  async () => prisma.tool.findMany({
    where: { status: "published", type: { in: ["software", "ai_skill"] } },
    select: {
      id: true, slug: true, name: true, englishName: true, type: true,
      shortDescription: true, englishValueProposition: true, downloadPrice: true,
      category: { select: { name: true } },
    },
    orderBy: [
      { isHomeRecommended: "desc" },
      { usageCount: "desc" },
      { downloadCount: "desc" },
      { sortOrder: "asc" },
      { id: "asc" },
    ],
    take: 6,
  }),
  ["public-search-hot-products"],
  { revalidate: 300, tags: ["public-tools"] },
);

export function formatSearchPriceLabel(price: unknown, locale: Locale): string {
  const value = Number(price ?? 0);
  if (!Number.isFinite(value) || value <= 0) return locale === "en" ? "Free" : "免费";
  return `¥${value.toFixed(2).replace(/\.00$/, "")}`;
}

export async function getSearchEmptyRecommendations(locale: Locale): Promise<SearchEmptyRecommendation[]> {
  if (!process.env.DATABASE_URL?.trim()) return [];
  try {
    const products = await getHotProducts();
    return products.map((product) => ({
      id: product.id,
      title: resolveLocalizedToolIdentity(product, locale).primaryName,
      category: resolveLocalizedToolCategoryName(product.category?.name, product.type, locale),
      href: buildCanonicalToolPath(product, locale),
      description: (locale === "en" ? product.englishValueProposition?.trim() : "") || product.shortDescription,
      priceLabel: formatSearchPriceLabel(product.downloadPrice, locale),
    }));
  } catch {
    console.error("[search] Hot product recommendations are temporarily unavailable.");
    return [];
  }
}
