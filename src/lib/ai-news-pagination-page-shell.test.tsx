import React, { Children, isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const publicContent = vi.hoisted(() => ({
  getPublicAiNewsDiscovery: vi.fn(async () => ({
    keywordCloudItems: [],
    topicCollectionItems: [],
  })),
  getPublicNewsCategories: vi.fn(async () => []),
  getPublicNewsListing: vi.fn(async (filters: { take?: number }) => ({
    articles: [],
    total: filters.take ? 0 : 10,
  })),
  getPublicNewsTags: vi.fn(async () => []),
  getPublicAiNewsTopics: vi.fn(async () => []),
}));

vi.mock("next/navigation", () => navigation);
vi.mock("@/lib/public-content", () => publicContent);
vi.stubGlobal("React", React);

import {
  AiNewsPageShell,
  buildAiNewsLanguageHrefs,
  getAiNewsPaginationLanguageHrefs,
  generateAiNewsPageMetadata,
} from "@/app/ai-news/page-shell";
import { StructuredData } from "@/components/structured-data";

function findElement(node: ReactNode, type: unknown): ReactNode | null {
  if (!isValidElement<{ children?: ReactNode }>(node)) return null;
  if (node.type === type) return node;

  for (const child of Children.toArray(node.props.children)) {
    const match = findElement(child, type);
    if (match) return match;
  }

  return null;
}

function pathname(value: unknown) {
  return new URL(String(value)).pathname;
}

describe("AI news pagination page shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "postgresql://configured.invalid/enhe");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("preserves only supported listing filters when switching locales", () => {
    expect(
      buildAiNewsLanguageHrefs({
        q: " agent workflow ",
        category: "category-a",
        tag: "tag-a",
        sort: "hot",
        page: "2",
        ignored: "drop",
      }),
    ).toEqual({
      zh: "/ai-news?q=agent+workflow&category=category-a&tag=tag-a&sort=hot&page=2",
      en: "/en/ai-news?q=agent+workflow&category=category-a&tag=tag-a&sort=hot&page=2",
    });
  });

  it("keeps paginated paths and avoids duplicating the page query", () => {
    expect(
      buildAiNewsLanguageHrefs(
        {
          q: "agent workflow",
          category: "category-a",
          tag: "tag-a",
          sort: "hot",
          page: "2",
          ignored: "drop",
        },
        2,
      ),
    ).toEqual({
      zh: "/ai-news/page/2?q=agent+workflow&category=category-a&tag=tag-a&sort=hot",
      en: "/en/ai-news/page/2?q=agent+workflow&category=category-a&tag=tag-a&sort=hot",
    });
  });

  it("generates a safe English switch link before client hydration when there is no equivalent page", async () => {
    await expect(getAiNewsPaginationLanguageHrefs(61, { sort: "hot", page: "61" }, "zh")).resolves.toEqual({
      zh: "/ai-news/page/61?sort=hot",
      en: "/en/ai-news?sort=hot",
    });
    expect(publicContent.getPublicNewsListing).toHaveBeenCalledWith(expect.objectContaining({
      locale: "en", sort: "hot", skip: 0, take: 0,
    }));
  });

  it("keeps equivalent pagination in either language when the target page exists", async () => {
    for (const locale of ["zh", "en"] as const) {
      publicContent.getPublicNewsListing.mockResolvedValueOnce({ articles: [], total: 18 });
      await expect(getAiNewsPaginationLanguageHrefs(2, {}, locale)).resolves.toEqual({
        zh: "/ai-news/page/2",
        en: "/en/ai-news/page/2",
      });
    }
  });

  it("returns not found when the requested page exceeds the actual page count", async () => {
    await expect(
      AiNewsPageShell({
        searchParams: Promise.resolve({}),
        forceLocale: "zh",
        pageOverride: 3,
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(navigation.notFound).toHaveBeenCalledOnce();
  });

  it("rejects an oversized query page before loading any news listing", async () => {
    await expect(
      AiNewsPageShell({
        searchParams: Promise.resolve({
          page: String(Number.MAX_SAFE_INTEGER),
        }),
        forceLocale: "zh",
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(publicContent.getPublicNewsListing).not.toHaveBeenCalled();
  });

  it("omits an English pagination alternate when that English page does not exist", async () => {
    const metadata = await generateAiNewsPageMetadata(
      "zh",
      Promise.resolve({}),
      3,
    );
    const languages = metadata.alternates?.languages as Record<string, string>;

    expect(pathname(metadata.alternates?.canonical)).toBe("/ai-news/page/3");
    expect(pathname(languages["zh-CN"])).toBe("/ai-news/page/3");
    expect(pathname(languages["x-default"])).toBe("/ai-news/page/3");
    expect(languages["en-US"]).toBeUndefined();
  });

  it.each([
    ["zh", "/ai-news/page/2", "/en/ai-news/page/2"],
    ["en", "/en/ai-news/page/2", "/ai-news/page/2"],
  ] as const)(
    "uses the current %s page in metadata, hreflang, and page schemas",
    async (locale, expectedPath, alternatePath) => {
      const metadata = await generateAiNewsPageMetadata(
        locale,
        Promise.resolve({}),
        2,
      );
      const languages = metadata.alternates?.languages as Record<
        string,
        string
      >;

      expect(pathname(metadata.alternates?.canonical)).toBe(expectedPath);
      expect(pathname(languages[locale === "en" ? "zh-CN" : "en-US"])).toBe(
        alternatePath,
      );

      const tree = await AiNewsPageShell({
        searchParams: Promise.resolve({}),
        forceLocale: locale,
        pageOverride: 2,
      });
      const structuredData = findElement(tree, StructuredData);
      expect(isValidElement(structuredData)).toBe(true);

      const schemas = (
        structuredData as ReturnType<typeof StructuredData>
      ).props.data as Array<{ "@type": string; url?: string }>;
      const collectionPage = schemas.find(
        (schema) => schema["@type"] === "CollectionPage",
      );
      const webPage = schemas.find((schema) => schema["@type"] === "WebPage");

      expect(pathname(collectionPage?.url)).toBe(expectedPath);
      expect(pathname(webPage?.url)).toBe(expectedPath);
    },
  );
});
