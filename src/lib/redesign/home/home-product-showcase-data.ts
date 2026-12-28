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
  if (!process.env.DATABASE_URL?.trim()) return items;
  try {
    const { getCachedPublicToolSlugIndex } = await import("@/lib/public-content");
    const published = await getCachedPublicToolSlugIndex();
    const canonical = new Map(published.map(tool => [tool.canonicalSlug, tool.canonicalSlug]));
    for (const tool of published) canonical.set(tool.slug, tool.canonicalSlug);
    function resolveHref(href: string) {
      const slug = getHomeShowcaseProductSlug(href);
      if (!slug) return href;
      const target = canonical.get(slug);
      if (!target) return null;
      return href.replace(/\/[^/?#]+\/?(?=[?#]|$)/, `/${target}`);
    }
    const kept = items.flatMap(item => {
      const zh = resolveHref(item.detailHref.zh);
      const en = resolveHref(item.detailHref.en);
      return zh && en ? [{ ...item, detailHref: { zh, en } }] : [];
    });
    return kept.length > 0 ? kept : items;
  } catch {
    return items;
  }
}
