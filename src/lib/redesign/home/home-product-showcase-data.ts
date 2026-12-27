import { getSettingsMap } from "@/lib/settings";
import {
  createDefaultHomeProductShowcase,
  getHomeShowcaseProductSlug,
  HOME_PRODUCT_SHOWCASE_SETTING_KEY,
  parseHomeProductShowcaseConfig,
  type HomeProductShowcaseItem,
} from "@/lib/redesign/home/home-product-showcase";

export { HOME_PRODUCT_SHOWCASE_SETTING_KEY };

export async function getHomeProductShowcase() {
  const settings = await getSettingsMap();
  const items = parseHomeProductShowcaseConfig(settings[HOME_PRODUCT_SHOWCASE_SETTING_KEY]) ?? createDefaultHomeProductShowcase();
  return filterUnpublishedShowcaseItems(items);
}

/** Drop showcase entries whose internal product page is no longer published. */
async function filterUnpublishedShowcaseItems(items: HomeProductShowcaseItem[]) {
  const slugs = [...new Set(items.flatMap((item) =>
    [item.detailHref.zh, item.detailHref.en]
      .map(getHomeShowcaseProductSlug)
      .filter((slug): slug is string => Boolean(slug)),
  ))];
  if (slugs.length === 0 || !process.env.DATABASE_URL?.trim()) return items;
  try {
    const { prisma } = await import("@/lib/db");
    const published = await prisma.tool.findMany({
      where: { slug: { in: slugs }, status: "published" },
      select: { slug: true },
    });
    const publishedSlugs = new Set(published.map((tool: { slug: string }) => tool.slug));
    const kept = items.filter((item) => {
      const slug = getHomeShowcaseProductSlug(item.detailHref.zh) ?? getHomeShowcaseProductSlug(item.detailHref.en);
      return !slug || publishedSlugs.has(slug);
    });
    return kept.length > 0 ? kept : items;
  } catch {
    return items;
  }
}
