import { afterEach, describe, expect, it, vi } from "vitest";
import { getHomeProductShowcase } from "./home-product-showcase-data";
import { createDefaultHomeProductShowcase, HOME_PRODUCT_SHOWCASE_SETTING_KEY } from "./home-product-showcase";

const mocks = vi.hoisted(() => ({ settings: vi.fn(), published: vi.fn() }));
vi.mock("@/lib/settings", () => ({ getSettingsMap: mocks.settings }));
vi.mock("@/lib/public-content", () => ({ getCachedPublicToolSlugIndex: mocks.published }));

describe("public homepage product links", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("resolves stored and canonical slugs in one lookup without rewriting external links", async () => {
    vi.stubEnv("DATABASE_URL", "mock");
    const [legacy, canonical, partner, removed] = createDefaultHomeProductShowcase();
    legacy.detailHref = { zh: "https://www.enhe-tech.com.cn/software/ai", en: "/en/software/ai?a=1#info" };
    canonical.detailHref = { zh: "/software/locmodel", en: "/en/software/locmodel" };
    partner.detailHref = { zh: "https://example.com/software/ai", en: "https://example.com/software/other" };
    removed.detailHref = { zh: "/software/removed", en: "/en/software/removed" };
    mocks.settings.mockResolvedValue({ [HOME_PRODUCT_SHOWCASE_SETTING_KEY]: JSON.stringify({
      version: 1, products: [legacy, canonical, partner, removed],
    }) });
    mocks.published.mockResolvedValue([{ slug: "ai", canonicalSlug: "locmodel" }]);

    expect((await getHomeProductShowcase()).map(item => item.detailHref)).toEqual([
      { zh: "https://www.enhe-tech.com.cn/software/locmodel", en: "/en/software/locmodel?a=1#info" },
      canonical.detailHref,
      partner.detailHref,
    ]);
    expect(mocks.published).toHaveBeenCalledOnce();
  });
});
