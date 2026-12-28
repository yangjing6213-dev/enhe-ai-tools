import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EnheRedesignSoftwareCatalog } from "@/components/redesign/software/EnheRedesignSoftwareCatalog";
import type { SoftwareCatalogPage } from "@/lib/redesign/software/software-production";

Object.assign(globalThis, { React });

vi.mock("next/navigation", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  useRouter: () => ({ replace: vi.fn() }),
}));

function read(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("SEO follow-up source contracts", () => {
  it("keeps admin access session-driven in the header instead of hard-removing it", () => {
    const header = read("src/components/site-header.tsx");
    const mobileNav = read("src/components/mobile-nav-menu.tsx");
    const accountControls = read("src/components/header-account-controls.tsx");
    const adminNav = read("src/components/header-admin-nav-link.tsx");
    const sessionGate = read("src/components/header-session-gate.tsx");

    expect(header).toContain("t.nav.admin");
    expect(mobileNav).toContain("showAdmin");
    expect(header).toContain("HeaderSessionGate");
    expect(sessionGate).toContain('showAdmin={user?.role === "admin"}');
    expect(adminNav).toContain("site-nav-link");
    expect(accountControls).toContain("site-user-chip");
  });

  it("adds AI news detail pages to the public cache header rules", () => {
    const nextConfig = read("next.config.ts");

    expect(nextConfig).toContain('source: "/ai-news/:slug*"');
    expect(nextConfig).toContain('source: "/en/ai-news/:slug*"');
  });

  it("introduces canonical slug helpers for tools and AI news", () => {
    const adminForm = read("src/lib/admin-form.ts");
    const aiNews = read("src/lib/ai-news.ts");
    const toolDetail = read("src/app/tools/[slug]/page-shell.tsx");
    const newsDetail = read("src/app/ai-news/[slug]/page-shell.tsx");

    expect(adminForm).toContain("buildSeoFriendlySlug");
    expect(aiNews).toContain("resolveAiNewsCanonicalSlug");
    expect(toolDetail).toContain("getCanonicalToolSlug");
    expect(toolDetail).toContain("permanentRedirect(");
    expect(newsDetail).toContain("getCanonicalAiNewsSlug");
    expect(newsDetail).toContain("permanentRedirect(buildCanonicalAiNewsPath(article, forceLocale))");
  });

  it("keeps public listing and tool detail content inside semantic main landmarks", () => {
    const listing: SoftwareCatalogPage = {
      items: [], newReleases: [], featuredProducts: [],
      total: 0, page: 1, pageSize: 12, totalPages: 0,
      hasPrevious: false, hasNext: false, previousHref: null, nextHref: null,
    };
    for (const locale of ["zh", "en"] as const) {
      const html = renderToStaticMarkup(React.createElement(EnheRedesignSoftwareCatalog, {
        locale, mode: "production", listing,
      }));
      expect(html.match(/<main\b/g)).toHaveLength(1);
      const mainContent = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
      expect(mainContent).toMatch(/<h1\b/);
      expect(mainContent).toContain("data-all-products-root");
    }
    const accountServices = read("src/app/account-services/page-shell.tsx");
    const skillLearning = read("src/app/skill-learning/page-shell.tsx");
    const aiNews = read("src/app/ai-news/page-shell.tsx");
    const aiTrends = read("src/app/ai-trends/page-shell.tsx");
    const pricing = read("src/app/pricing/page-shell.tsx");
    const toolDetail = read("src/app/tools/[slug]/page-shell.tsx");
    const legalDetail = read("src/app/legal/[slug]/page-shell.tsx");

    for (const source of [
      accountServices,
      skillLearning,
      aiNews,
      aiTrends,
      pricing,
      toolDetail,
      legalDetail,
    ]) {
      expect(source).toContain("<main");
    }
  });

  it("only emits English AI news detail alternates when the English article is indexable while listings stay aligned", () => {
    const newsDetail = read("src/app/ai-news/[slug]/page-shell.tsx");
    const publicContent = read("src/lib/public-content.ts");

    expect(newsDetail).toContain("hasIndexableEnglishPage");
    expect(newsDetail).toContain("buildAvailableLanguageAlternates");
    expect(newsDetail).toContain(
      'hasIndexableEnglishPage ? ["zh", "en"] : ["zh"]',
    );
    expect(publicContent).toContain("isEnglishNewsArticleIndexable");
    expect(publicContent).toMatch(/filters\.locale === "en"\s*\? candidateArticles\.filter\(isEnglishNewsArticleIndexable\)/);
  });
});
