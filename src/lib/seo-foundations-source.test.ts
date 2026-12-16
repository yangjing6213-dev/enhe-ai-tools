import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");

function read(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}

describe("SEO foundations source contract", () => {
  it("gives public pages explicit metadata and h1 headings", () => {
    const homeMetadata = read("src/app/home-metadata.ts");
    const ui = read("src/components/ui.tsx");
    const software = read("src/app/software/page-shell.tsx");
    const softwareCatalog = read(
      "src/components/redesign/software/EnheRedesignSoftwareCatalog.tsx",
    );
    const onlineTools = read("src/app/online-tools/page-shell.tsx");
    const skillLearning = read("src/app/skill-learning/page-shell.tsx");
    const pricing = read("src/app/pricing/page-shell.tsx");
    const tutorials = read("src/app/tutorials/page-shell.tsx");
    const legal = read("src/app/legal/[slug]/page-shell.tsx");

    expect(ui).toContain('as?: "h1" | "h2"');
    expect(ui).toContain("const TitleTag");
    expect(homeMetadata).toContain('locale: forceLocale === "en" ? "en_US" : "zh_CN"');
    expect(homeMetadata).toContain("buildHomeMetadataTitle");

    expect(software).toContain("buildListingMetadataTitle");
    expect(softwareCatalog).toMatch(/<h1(?:\s[^>]*)?>/);

    for (const page of [onlineTools, skillLearning, pricing, tutorials]) {
      expect(page).toContain('as="h1"');
      expect(page).toMatch(/build(?:Listing)?MetadataTitle/);
    }

    expect(pricing).toContain("generatePricingPageMetadata");
    expect(pricing).toContain('path: "/pricing"');
    expect(pricing).toContain('locale: forceLocale === "en" ? "en_US" : "zh_CN"');
    expect(tutorials).toContain("generateTutorialsPageMetadata");
    expect(tutorials).toContain('path: "/tutorials"');
    expect(legal).toContain("generateLegalPageMetadata");
    expect(legal).toContain("buildPageMetadata");
    expect(legal).toContain("buildMetadataTitle");
    expect(legal).toContain("path: `/legal/${slug}`");
  });

  it("adds site-wide and detail-page JSON-LD contracts", () => {
    const publicChrome = read("src/components/public-site-chrome.tsx");
    const brandEntity = read("src/lib/brand-entity.ts");
    const toolDetail = read("src/app/tools/[slug]/page-shell.tsx");
    const software = read("src/app/software/page-shell.tsx");
    const tutorials = read("src/app/tutorials/page-shell.tsx");
    const seo = read("src/lib/seo.ts");

    expect(publicChrome).toContain("StructuredData");
    expect(publicChrome).toContain("WebSite");
    expect(publicChrome).toContain("Organization");
    expect(publicChrome).toContain("SearchAction");
    expect(publicChrome).toContain("buildLocalePath");
    expect(brandEntity).toContain("sameAs");
    expect(publicChrome).toContain("contactPoint");

    expect(software).toContain("BreadcrumbList");
    expect(toolDetail).toContain("BreadcrumbList");
    expect(toolDetail).toContain("SoftwareApplication");
    expect(toolDetail).toContain("buildProductStructuredData");
    expect(seo).toContain('"@type": "Product"');
    expect(toolDetail).toContain("Service");
    expect(toolDetail).toContain("Course");
    expect(toolDetail).toContain("faq: ");
    expect(toolDetail).toContain("aggregateRating");
    expect(toolDetail).toContain("hasOfferCatalog");
    expect(toolDetail).toContain("CourseInstance");
    expect(tutorials).toContain('"@type": "HowTo"');
  });

  it("uses stable sitemap timestamps and cached public settings", () => {
    const sitemap = read("src/app/sitemap.ts");
    const discovery = read("src/lib/public-discovery-manifest.ts");
    const settings = read("src/lib/settings.ts");

    expect(sitemap).toContain("export const revalidate");
    expect(sitemap).toContain("publicDiscoveryRoutes");
    expect(discovery).toContain('path: "/skill-learning"');
    expect(discovery).toContain('path: "/en/skill-learning"');
    expect(discovery).toContain('path: "/legal/copyright-complaint"');
    expect(discovery).toContain('path: "/legal/minor-protection"');
    expect(sitemap).not.toContain("const now = new Date()");

    expect(settings).toContain("unstable_cache");
    expect(settings).toContain("site-settings");
  });
});
