import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SOFTWARE_CATALOG_PAGE_SIZE,
  buildPublicSoftwareCatalogItem,
  buildSoftwareCatalogLanguageHrefs,
  buildSoftwareCatalogPage,
  parseSoftwareCatalogSearchParams,
  type PublicSoftwareCatalogRow,
} from "@/lib/redesign/software/software-production";

function buildRows(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const item = index + 1;

    return {
      id: `tool-${item}`,
      slug: `tool-${item}`,
      name: `工具 ${item}`,
      englishName: `Practical AI Tool ${item}`,
      type: "software" as const,
      valueProposition: "省下重复整理时间，直接开始可复用的流程。",
      englishValueProposition: "Skip repetitive sorting and start with a reusable workflow.",
      shortDescription:
        "[[zh]]用于完成真实工作任务。[[/zh]][[en]]A practical AI tool for completing a clear everyday workflow.[[/en]]",
      content:
        "[[zh]]用于完成真实工作任务，并提供可复用的操作流程。[[/zh]][[en]]This practical AI tool explains the complete workflow, expected outcome, operating boundary, and useful next steps for everyday work.[[/en]]",
      coverImage: item % 2 === 0 ? `/images/tool-${item}.png` : null,
      isDownloadPaid: item % 2 === 0,
      downloadPrice: item % 2 === 0 ? item : 0,
      isHomeRecommended: item <= 3,
      sortOrder: item,
      createdAt: new Date(Date.UTC(2026, 0, item)),
      category: { name: "视频生成" },
      priceSpecs: [],
    };
  });
}

describe("production software catalog adapter", () => {
  it.each(["zh", "en"] as const)("shows up to three featured models independently of software in %s", locale => {
    const rows = buildRows(6).map(row => ({
      ...row, id: "model-" + row.sortOrder, type: "ai_model" as const,
      isHomeRecommended: row.sortOrder > 1,
    }));
    const page = buildSoftwareCatalogPage({ rows: [...buildRows(3), ...rows], locale, page: 1, catalogType: "ai_model" });
    expect(page?.featuredProducts.map(item => item.id)).toEqual(["model-2", "model-3", "model-4"]);
    expect(page?.items).toHaveLength(6);
    expect(page?.total).toBe(6);
    expect(page?.featuredProducts.every(item => item.detailHref.startsWith(locale === "zh" ? "/ai-models/" : "/en/ai-models/"))).toBe(true);
  });

  it("builds the ComfyUI workflow listing with workflow categories and route", () => {
    const rows = buildRows(1).map((row) => ({
      ...row,
      type: "comfyui_workflow",
      slug: "workflow-1",
      category: { name: "文生图" },
    })) as unknown as PublicSoftwareCatalogRow[];
    const page = buildSoftwareCatalogPage({
      rows,
      locale: "zh",
      page: 1,
      catalogType: "comfyui_workflow",
    });

    expect(page?.items[0]).toMatchObject({
      type: "comfyui_workflow",
      categoryId: "text-to-image",
      detailHref: "/comfyui-workflows/workflow-1",
    });
  });

  it("uses the separately managed bilingual value proposition instead of the product summary", () => {
    const rows = buildRows(1);

    expect(buildPublicSoftwareCatalogItem(rows[0], "zh").valueProposition).toBe(
      "省下重复整理时间，直接开始可复用的流程。",
    );
    expect(buildPublicSoftwareCatalogItem(rows[0], "en").valueProposition).toBe(
      "Skip repetitive sorting and start with a reusable workflow.",
    );
  });

  it("does not reuse the product summary as value copy before an editor supplies one", () => {
    const row = { ...buildRows(1)[0], valueProposition: null, englishValueProposition: null };

    expect(buildPublicSoftwareCatalogItem(row, "zh").valueProposition).toBeUndefined();
    expect(buildPublicSoftwareCatalogItem(row, "en").valueProposition).toBeUndefined();
  });

  it("carries only an actual AI Skill safety review to its catalog card", () => {
    const row = { ...buildRows(1)[0], type: "ai_skill" as const };
    expect(buildPublicSoftwareCatalogItem(row, "zh").securityReviewedAt).toBeNull();
    const reviewedAt = new Date("2026-10-26T08:00:00.000Z");
    expect(buildPublicSoftwareCatalogItem({ ...row, securityReviewedAt: reviewedAt }, "zh").securityReviewedAt).toEqual(reviewedAt);
  });

  it("carries the administrator's manual safety review date to product cards", () => {
    const reviewedAt = new Date("2026-10-20T08:00:00.000Z");
    const rows = buildRows(1);
    Object.assign(rows[0], { securityReviewedAt: reviewedAt });

    expect(buildSoftwareCatalogPage({ rows, locale: "zh", page: 1 })?.items[0]?.securityReviewedAt).toEqual(reviewedAt);
  });

  it("searches all published rows before pagination and combines category filters", () => {
    const rows = buildRows(25);
    rows[24].name = "独有语音助手";
    rows[24].category = { name: "语音音频" };
    const result = buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, q: "语音助手" });
    expect(result).toMatchObject({ total: 1, totalPages: 1 });
    expect(result?.items.map((item) => item.id)).toEqual(["tool-25"]);
    expect(buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, category: "video", q: "语音助手" })?.total).toBe(0);
    expect(buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, q: "PRactical AI Tool 25" })?.total).toBe(1);
    expect(buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, q: "不存在的产品" })?.items).toEqual([]);
  });

  it("preserves search in paging and language links and rejects repeated query values", () => {
    const rows = buildRows(25);
    expect(parseSoftwareCatalogSearchParams({ q: "  AI  " })).toMatchObject({ q: "AI" });
    expect(parseSoftwareCatalogSearchParams({ q: ["AI", "Skill"] })).toBeNull();
    const result = buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, q: "Practical" });
    expect(result?.nextHref).toBe("/software?page=2&q=Practical");
    expect(buildSoftwareCatalogLanguageHrefs(rows, undefined, 2, "Practical")).toEqual({
      zh: "/software?page=2&q=Practical",
      en: "/en/software?page=2&q=Practical",
    });
  });

  it("uses an exact 12-item server pagination contract for 25 published rows", () => {
    const rows = buildRows(25);
    const first = buildSoftwareCatalogPage({ rows, locale: "zh", page: 1 });
    const second = buildSoftwareCatalogPage({ rows, locale: "zh", page: 2 });
    const third = buildSoftwareCatalogPage({ rows, locale: "zh", page: 3 });

    expect(SOFTWARE_CATALOG_PAGE_SIZE).toBe(12);
    expect(first?.items).toHaveLength(12);
    expect(second?.items).toHaveLength(12);
    expect(third?.items).toHaveLength(1);
    expect(first).toMatchObject({
      total: 25,
      page: 1,
      pageSize: 12,
      totalPages: 3,
      hasPrevious: false,
      hasNext: true,
      previousHref: null,
      nextHref: "/software?page=2",
    });
    expect(second).toMatchObject({
      page: 2,
      hasPrevious: true,
      hasNext: true,
      previousHref: "/software",
      nextHref: "/software?page=3",
    });
    expect(third).toMatchObject({
      page: 3,
      hasPrevious: true,
      hasNext: false,
      previousHref: "/software?page=2",
      nextHref: null,
    });
    expect(first?.items[0]?.id).toBe("tool-1");
    expect(second?.items[0]?.id).toBe("tool-13");
    expect(third?.items[0]?.id).toBe("tool-25");
  });

  it("returns null for an out-of-range page instead of a soft 404", () => {
    expect(buildSoftwareCatalogPage({ rows: buildRows(25), locale: "zh", page: 4 })).toBeNull();
    expect(buildSoftwareCatalogPage({ rows: [], locale: "zh", page: 2 })).toBeNull();
    expect(buildSoftwareCatalogPage({ rows: [], locale: "zh", page: 1 })).toMatchObject({
      items: [],
      total: 0,
      totalPages: 0,
    });
  });

  it("builds bilingual canonical detail links and only public card fields", () => {
    const zh = buildSoftwareCatalogPage({ rows: buildRows(2), locale: "zh", page: 1 });
    const en = buildSoftwareCatalogPage({ rows: buildRows(2), locale: "en", page: 1 });

    expect(zh?.items.map((item) => item.detailHref)).toEqual([
      "/software/tool-1",
      "/software/tool-2",
    ]);
    expect(en?.items.map((item) => item.detailHref)).toEqual([
      "/en/software/tool-1",
      "/en/software/tool-2",
    ]);
    expect(en?.items.every((item) => item.name.startsWith("Practical AI Tool"))).toBe(true);
    expect(JSON.stringify({ zh, en })).not.toMatch(
      /fileUrl|filePath|downloadFile|objectKey|delivery|orders|permanentUrl/i,
    );
  });

  it("builds a separate bilingual local-model catalog using the shared product-card data", () => {
    const rows = buildRows(2).map((row) => ({ ...row, type: "ai_model" as const }));
    const zh = buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, catalogType: "ai_model" });
    const en = buildSoftwareCatalogPage({ rows, locale: "en", page: 1, catalogType: "ai_model" });

    expect(zh?.items).toHaveLength(2);
    expect(zh?.items.every((item) => item.type === "ai_model")).toBe(true);
    expect(zh?.items[0]?.detailHref).toBe("/ai-models/tool-1");
    expect(en?.items[0]?.detailHref).toBe("/en/ai-models/tool-1");
    expect(buildSoftwareCatalogPage({ rows: buildRows(2), locale: "zh", page: 1, catalogType: "ai_model" })?.items).toEqual([]);
  });

  it.each(["software", "comfyui_workflow"] as const)("retains named %s products across English pages while their body awaits translation", catalogType => {
    const rows = buildRows(13).map(row => ({ ...row, type: catalogType, shortDescription: "仅中文说明", content: "仅中文内容" }));
    const pages = [1, 2].map(page => buildSoftwareCatalogPage({ rows, locale: "en", page, catalogType }));
    expect(pages.map(p => p?.items.length)).toEqual([12, 1]);
    expect(new Set(pages.flatMap(p => p?.items.map(item => item.id))).size).toBe(13);
    expect(pages[1]?.items[0].name).toBe("Practical AI Tool 13");
  });

  it("includes published local models with Chinese-only copy in the English catalog", () => {
    const rows = buildRows(6).map((row, index) => ({
      ...row,
      type: "ai_model" as const,
      englishName: index === 0 ? row.englishName : null,
      shortDescription: index === 0 ? row.shortDescription : "适用于本地部署。",
      content: index === 0 ? row.content : "安装和配置步骤。",
    }));
    const zh = buildSoftwareCatalogPage({ rows, locale: "zh", page: 1, catalogType: "ai_model" });
    const en = buildSoftwareCatalogPage({ rows, locale: "en", page: 1, catalogType: "ai_model" });

    expect(en?.total).toBe(6);
    expect(en?.items.map(({ id }) => id)).toEqual(zh?.items.map(({ id }) => id));
    expect(en?.items.map(({ detailHref }) => detailHref)).toContain("/en/ai-models/tool-6");
  });

  it("exposes real card metadata and omits missing metrics", () => {
    const rows = buildRows(2);
    const page = buildSoftwareCatalogPage({ rows: [{ ...rows[1], downloadCount: 7, usageCount: 2 }], locale: "zh", page: 1 });
    expect(page?.items[0]).toMatchObject({
      type: "software", secondaryName: "Practical AI Tool 2", isPaid: true,
      highlights: ["软件应用", "付费下载"], downloadCount: 7, usageCount: 2,
    });
    expect(buildSoftwareCatalogPage({ rows: [rows[0]], locale: "en", page: 1 })?.items[0]).toMatchObject({
      secondaryName: null, isPaid: false, downloadCount: 0, usageCount: 0,
    });
  });

  it("caps new releases at four and featured products at three using tracked fields", () => {
    const page = buildSoftwareCatalogPage({ rows: buildRows(25), locale: "zh", page: 1 });

    expect(page?.newReleases).toHaveLength(4);
    expect(page?.newReleases.map((item) => item.id)).toEqual([
      "tool-25",
      "tool-24",
      "tool-23",
      "tool-22",
    ]);
    expect(page?.featuredProducts).toHaveLength(3);
    expect(page?.featuredProducts.map((item) => item.id)).toEqual([
      "tool-1",
      "tool-2",
      "tool-3",
    ]);
  });

  it("accepts cache-hit rows after a JSON round trip", () => {
    const cachedRows = JSON.parse(
      JSON.stringify(buildRows(2)),
    ) as PublicSoftwareCatalogRow[];

    expect(
      buildSoftwareCatalogPage({ rows: cachedRows, locale: "zh", page: 1 })
        ?.items,
    ).toHaveLength(2);
  });

  it("uses downloadPrice fallback only for downloadable product types", () => {
    const base = buildRows(1)[0];
    const rows: PublicSoftwareCatalogRow[] = [
        {
          ...base,
          id: "online-fallback",
          slug: "online-fallback",
          type: "online",
          downloadPrice: 99,
          priceSpecs: [],
        },
        {
          ...base,
          id: "online-spec",
          slug: "online-spec",
          type: "online",
          downloadPrice: 99,
          priceSpecs: [{ price: 8, status: "active", sortOrder: 0 }],
        },
        {
          ...base,
          id: "software-fallback",
          slug: "software-fallback",
          type: "software",
          isDownloadPaid: true,
          downloadPrice: 19,
          priceSpecs: [],
        },
        {
          ...base,
          id: "model-fallback",
          slug: "model-fallback",
          type: "ai_model",
          isDownloadPaid: true,
          downloadPrice: 24,
          priceSpecs: [],
        },
      ];
    const prices = Object.fromEntries(
      rows.map((row) => [row.id, buildPublicSoftwareCatalogItem(row, "zh").price]),
    );

    expect(prices).toMatchObject({
      "online-fallback": "免费",
      "online-spec": "¥8.00",
      "software-fallback": "¥19.00",
      "model-fallback": "¥24.00",
    });
  });

  it("uses opaque same-origin media URLs and rejects arbitrary external images", () => {
    const base = buildRows(1)[0];
    const page = buildSoftwareCatalogPage({
      rows: [
        {
          ...base,
          id: "cos-cover",
          slug: "cos-cover",
          coverImage:
            "https://enhe-ai-tools-1303691623.cos.ap-shanghai.myqcloud.com/tool-cover-a-skill/cover.png",
        },
        {
          ...base,
          id: "external-cover",
          slug: "external-cover",
          coverImage: "https://tracker.example/cover.png",
        },
      ],
      locale: "zh",
      page: 1,
    });

    expect(page?.items.find((item) => item.id === "cos-cover")?.media?.src).toBe(
      "/api/tool-images?id=cos-cover",
    );
    expect(page?.items.find((item) => item.id === "external-cover")?.media).toBeNull();
    expect(JSON.stringify(page)).not.toContain("myqcloud.com");
  });

  it("falls language switching back to page one when the peer locale lacks that page", () => {
    const rows: PublicSoftwareCatalogRow[] = buildRows(13);
    rows[12] = {
      ...rows[12],
      englishName: null,
      shortDescription: "[[zh]]仅中文公开说明。[[/zh]]",
      content: "[[zh]]仅中文公开内容。[[/zh]]",
    };

    expect(buildSoftwareCatalogLanguageHrefs(rows, undefined, 2)).toEqual({
      zh: "/software?page=2",
      en: "/en/software",
    });
    expect(buildSoftwareCatalogLanguageHrefs(rows, "video", 1)).toEqual({
      zh: "/software?category=video",
      en: "/en/software?category=video",
    });
  });

  it("respects a verified use category before matching input media in the name", () => {
    const [sample] = buildRows(1);
    const rows = [
      { ...sample, id: "presenter", slug: "infinitetalk-ai", name: "图片与音频制作数字人视频", category: { name: "数字人口播" } },
      { ...sample, id: "workspace", slug: "local-video", name: "用图片生成视频", category: { name: "视频生成" } },
    ];
    expect(buildSoftwareCatalogPage({ rows, locale: "zh", category: "presenter", page: 1 })?.items.map((item) => item.id)).toEqual(["presenter"]);
    expect(buildSoftwareCatalogPage({ rows, locale: "zh", category: "video", page: 1 })?.items.map((item) => item.id)).toEqual(["workspace"]);
  });

  it("maps the approved category parameter to a server-filtered result and preserves it in pagination", () => {
    const rows = [
      ...buildRows(13),
      {
        ...buildRows(1)[0],
        id: "audio-tool",
        slug: "audio-tool",
        category: { name: "语音生成" },
      },
    ];
    const video = buildSoftwareCatalogPage({
      rows,
      locale: "zh",
      category: "video",
      page: 1,
    });

    expect(video?.total).toBe(13);
    expect(video?.items).toHaveLength(12);
    expect(video?.nextHref).toBe("/software?category=video&page=2");
    expect(video?.items.every((item) => item.categoryId === "video")).toBe(true);
  });

  it("normalizes page one and rejects invalid pages or categories", () => {
    expect(parseSoftwareCatalogSearchParams({})).toEqual({ page: 1, category: undefined });
    expect(parseSoftwareCatalogSearchParams({ page: "1" })).toEqual({
      page: 1,
      category: undefined,
    });
    expect(parseSoftwareCatalogSearchParams({ category: "all" })).toEqual({
      page: 1,
      category: undefined,
    });
    expect(parseSoftwareCatalogSearchParams({ page: "2", category: "audio" })).toEqual({
      page: 2,
      category: "audio",
    });
    expect(parseSoftwareCatalogSearchParams({ page: "0" })).toBeNull();
    expect(parseSoftwareCatalogSearchParams({ page: "1.5" })).toBeNull();
    expect(parseSoftwareCatalogSearchParams({ page: ["1", "2"] })).toBeNull();
    expect(parseSoftwareCatalogSearchParams({ category: "unknown" })).toBeNull();
  });
});

describe("software route data boundary", () => {
  const loadContentModule = vi.fn();
  const getRows = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    loadContentModule.mockReset();
    getRows.mockReset();
    vi.doMock("@/lib/public-content", () => {
      loadContentModule();
      return { getPublicSoftwareCatalogRows: getRows };
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("@/lib/public-content");
  });

  it.each([undefined, "", " \t "])(
    "does not load content for either DB-free locale (DATABASE_URL=%s)",
    async (databaseUrl) => {
      vi.stubEnv("DATABASE_URL", databaseUrl);
      const { getProductionSoftwareRouteData } = await import("./software-production");

      for (const locale of ["zh", "en"] as const) {
        for (const category of [undefined, "video"]) {
          const result = await getProductionSoftwareRouteData({
            locale,
            searchParams: { category },
          });
          expect(result).toMatchObject({
            listing: { items: [], total: 0, page: 1, totalPages: 0 },
            languageHrefs: {
              zh: `/software${category ? "?category=video" : ""}`,
              en: `/en/software${category ? "?category=video" : ""}`,
            },
          });
        }
      }
      expect(loadContentModule).not.toHaveBeenCalled();
      expect(getRows).not.toHaveBeenCalled();
    },
  );

  it("preserves DB-free invalid and out-of-range route rejection without loading content", async () => {
    vi.stubEnv("DATABASE_URL", undefined);
    const { getProductionSoftwareRouteData } = await import("./software-production");
    for (const locale of ["zh", "en"] as const) {
      for (const searchParams of [{ page: "2" }, { page: "0" }, { category: "unknown" }]) {
        await expect(getProductionSoftwareRouteData({ locale, searchParams })).resolves.toBeNull();
      }
    }
    expect(loadContentModule).not.toHaveBeenCalled();
    expect(getRows).not.toHaveBeenCalled();
  });

  it("preserves configured pagination, locale fallback, empty catalogs and outage rejection", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://configured.invalid/enhe");
    const rows: PublicSoftwareCatalogRow[] = buildRows(13);
    rows[12] = { ...rows[12], englishName: null, shortDescription: "仅中文说明", content: "仅中文内容" };
    getRows.mockResolvedValue(rows);
    const { getProductionSoftwareRouteData } = await import("./software-production");
    const result = await getProductionSoftwareRouteData({ locale: "zh", searchParams: { page: "2" } });
    expect(result?.listing?.items.map((item) => item.id)).toEqual(["tool-13"]);
    expect(result?.languageHrefs).toEqual({ zh: "/software?page=2", en: "/en/software" });
    expect(loadContentModule).toHaveBeenCalledOnce();
    expect(getRows).toHaveBeenCalledOnce();

    getRows.mockResolvedValue([]);
    await expect(getProductionSoftwareRouteData({ locale: "en", searchParams: {} })).resolves.toMatchObject({
      listing: { items: [], total: 0 },
    });
    const outage = new Error("catalog unavailable");
    getRows.mockRejectedValue(outage);
    await expect(getProductionSoftwareRouteData({ locale: "en", searchParams: {} })).rejects.toBe(outage);
  });
});
