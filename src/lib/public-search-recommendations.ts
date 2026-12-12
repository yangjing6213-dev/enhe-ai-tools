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
