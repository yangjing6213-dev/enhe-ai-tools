import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { middleware } from "@/middleware";
import { SOFTWARE_CATEGORIES } from "@/lib/redesign/software/software-categories";
import {
  FEATURED_PRODUCT_IDS,
  NEW_RELEASE_IDS,
  SOFTWARE_PRODUCTS,
} from "@/lib/redesign/software/software-products";

const srcRoot = join(process.cwd(), "src");

function readCandidate(relativePath: string) {
  const path = join(srcRoot, relativePath);
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

describe("AI tools candidate catalog", () => {
  it("uses the locale helper, server html locale header, and noindex preview metadata", () => {
    const page = readCandidate("app/redesign-preview/software/page.tsx");
    const layout = readCandidate("app/redesign-preview/software/layout.tsx");

    expect(page).toContain("resolveRedesignPreviewLocale");
    expect(page).toContain("x-enhe-locale");
    expect(page).toContain("EnheRedesignHeader");
    expect(page).toContain("EnheRedesignFooter");
    expect(page).toContain("/redesign-preview/software?locale=en");
    expect(page).toContain("/redesign-preview/software?locale=zh");
    expect(layout).toContain("@/styles/redesign/tokens.css");
    expect(layout).toContain("@/styles/redesign/shell.css");
    expect(layout).toContain("@/styles/redesign/software.css");
    expect(layout).toContain("index: false");
    expect(layout).toContain("follow: false");
    expect(layout).toContain("noarchive: true");
    expect(layout).toContain("noimageindex: true");
    expect(layout).toContain("x-enhe-html-locale");
    expect(layout).toMatch(/<html\s+lang=\{/);
    expect(page).not.toContain("document.documentElement.lang");
  });

  it("keeps preview locale queries so page content and html lang follow the selected locale", () => {
    const renderResponse = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/redesign-preview/software?locale=en", {
        headers: { cookie: "enhe_locale=zh" },
      }),
    );

    expect(renderResponse.status).toBe(200);
    expect(renderResponse.headers.get("location")).toBeNull();
    expect(renderResponse.headers.get("x-middleware-request-x-enhe-html-locale")).toBe("en");
    expect(renderResponse.headers.get("x-middleware-request-x-enhe-locale")).toBe("en");
    expect(renderResponse.cookies.get("enhe_locale")?.value).toBe("en");
  });

  it("keeps one H1, three ordered sections, and the exact 4/2/11 preview section contract", () => {
    const catalog = readCandidate("components/redesign/software/EnheRedesignSoftwareCatalog.tsx");
    const previewCatalog = readCandidate(
      "components/redesign/software/EnheRedesignSoftwarePreviewCatalog.tsx",
    );
    const previewBranch = catalog.split("function renderPreviewCatalog")[1] ?? "";

    const sectionOrder = [
      'sectionId="new-releases"',
      'sectionId="featured-products"',
      'data-section="all-products"',
    ] as const;

    let lastIndex = -1;
    for (const marker of sectionOrder) {
      const nextIndex = previewBranch.indexOf(marker);
      expect(nextIndex, `missing or misordered marker: ${marker}`).toBeGreaterThan(lastIndex);
      lastIndex = nextIndex;
    }

    expect(catalog).toMatch(/<h1(?:\s[^>]*)?>/);
    expect(catalog).toContain("{copy.page.h1}");
    expect(catalog).not.toContain("redesign-software-label");
    expect(previewCatalog).toContain("NEW_RELEASE_IDS");
    expect(previewCatalog).toContain("FEATURED_PRODUCT_IDS");
    expect(previewCatalog).toContain("SOFTWARE_PRODUCTS");
    expect(NEW_RELEASE_IDS).toHaveLength(4);
    expect(FEATURED_PRODUCT_IDS).toHaveLength(2);
    expect(SOFTWARE_PRODUCTS).toHaveLength(11);
  });

  it("renders the frozen bilingual product links without production mutations or external media fields", () => {
    const card = readCandidate("components/redesign/software/EnheRedesignSoftwareCard.tsx");

    expect(SOFTWARE_PRODUCTS.every((product) => product.detailHref.zh.startsWith("/"))).toBe(true);
    expect(SOFTWARE_PRODUCTS.every((product) => product.detailHref.en.startsWith("/en/"))).toBe(true);
    expect(SOFTWARE_PRODUCTS.every((product) => !/^https?:/i.test(product.detailHref.zh))).toBe(true);
    expect(SOFTWARE_PRODUCTS.every((product) => !/^https?:/i.test(product.detailHref.en))).toBe(true);
    expect(card).toContain('const CardElement = listItem ? "div" : "article"');
    expect(card).toContain("<CardElement");
    expect(card).toContain('role={listItem ? "listitem" : undefined}');
    expect(card).toContain("detailHref");
    expect(card).toContain("alt=");
    expect(card).toContain("onError");
    expect(card).not.toMatch(/File\.file(?:Url|Path)|rating|downloadFile|orders|payment|OAuth|fetch\(/i);
    expect(card).toContain("redesign-software-card-description");
    expect(card).toContain("product.valueProposition");
    expect(card).not.toContain("product.description");
  });

  it("gives only the leading model cover high load priority", () => {
    const catalog = readCandidate("components/redesign/software/EnheRedesignSoftwareCatalog.tsx");
    const card = readCandidate("components/redesign/software/EnheRedesignSoftwareCard.tsx");

    expect(catalog).toContain("prioritizeFirstImage={isModelCatalog}");
    expect(catalog).toContain("prioritizeImage={isModelCatalog && listing.featuredProducts.length === 0 && index === 0}");
    expect(catalog).toContain("prioritizeImage={prioritizeFirstImage && index === 0}");
    expect(card).toContain('loading={prioritizeImage ? "eager" : undefined}');
    expect(card).toContain('fetchPriority={prioritizeImage ? "high" : undefined}');
  });

  it("defines all seven categories with the documented keyboard traversal and shared visibility event", () => {
    const selector = readCandidate(
      "components/redesign/software/EnheRedesignSoftwareCategorySelector.tsx",
    );
    const loadMore = readCandidate(
      "components/redesign/software/EnheRedesignSoftwareLoadMore.tsx",
    );

    expect(SOFTWARE_CATEGORIES).toHaveLength(8);
    expect(selector).toContain("SOFTWARE_CATEGORIES");
    expect(selector).toContain("aria-pressed");
    expect(selector).toContain("data-selected-category");
    expect(selector).toContain("ArrowUp");
    expect(selector).toContain("ArrowDown");
    expect(selector).toContain('event.key === " "');
    expect(selector).toContain("focusedIndex");
    expect(selector).toContain("?.click()");
    expect(selector).toMatch(/focus\(\)/);
    expect(selector).toContain("software-catalog:visibility-change");
    expect(loadMore).toMatch(/SOFTWARE_CATALOG_VISIBILITY_EVENT|software-catalog:visibility-change/);
  });

  it("keeps two all-product cards hidden at first and preserves the crawlable page-two link", () => {
    const catalog = readCandidate("components/redesign/software/EnheRedesignSoftwareCatalog.tsx");
    const selector = readCandidate(
      "components/redesign/software/EnheRedesignSoftwareCategorySelector.tsx",
    );
    const loadMore = readCandidate("components/redesign/software/EnheRedesignSoftwareLoadMore.tsx");
    const selectorImportBlock = catalog.match(
      /import\s*\{([\s\S]*?)\}\s*from\s*"\.\/EnheRedesignSoftwareCategorySelector";/,
    )?.[1];

    expect(loadMore).toContain("data-load-more");
    expect(loadMore).toContain("data-loaded");
    expect(loadMore).toContain('"true"');
    expect(catalog).toContain("INITIAL_VISIBLE_ALL_PRODUCTS");
    expect(catalog).toContain("const INITIAL_VISIBLE_ALL_PRODUCTS = 9;");
    expect(catalog).toContain("index >= INITIAL_VISIBLE_ALL_PRODUCTS");
    expect(selectorImportBlock).toContain("EnheRedesignSoftwareCategorySelector");
    expect(selectorImportBlock).not.toContain("INITIAL_VISIBLE_ALL_PRODUCTS");
    expect(selector).not.toContain("export const INITIAL_VISIBLE_ALL_PRODUCTS");
    expect(catalog).toContain('href="?page=2"');
    expect(catalog).toContain('rel="next"');
    expect(SOFTWARE_PRODUCTS.slice(9)).toHaveLength(2);
  });

  it("routes category changes and load-more through the shared visibility event after state is reflected", () => {
    const selector = readCandidate(
      "components/redesign/software/EnheRedesignSoftwareCategorySelector.tsx",
    );
    const loadMore = readCandidate(
      "components/redesign/software/EnheRedesignSoftwareLoadMore.tsx",
    );

    const categoryChangePath = selector.match(
      /catalogRoot\.dataset\.selectedCategory = selectedCategory\.id;[\s\S]*?catalogRoot\.dispatchEvent\([\s\S]*?\);\s*\}, \[rootId, selectedCategory\.id, usesServerNavigation\]\);/,
    )?.[0];
    const loadMoreClickPath = loadMore.match(
      /onClick=\{\(\) => \{[\s\S]*?catalogRoot\.dispatchEvent\([\s\S]*?\);\s*\}\}/,
    )?.[0];

    expect(categoryChangePath).toBeTruthy();
    expect(categoryChangePath).not.toContain("reconcileSoftwareCatalogVisibility");
    expect(loadMoreClickPath).toBeTruthy();
    expect(loadMoreClickPath).toMatch(/data-loaded/);
    expect(loadMoreClickPath).not.toContain("reconcileSoftwareCatalogVisibility");
    expect(loadMore).not.toContain("reconcileSoftwareCatalogVisibility");
  });
});
