import { afterEach, describe, expect, it, vi } from "vitest";

const { findTools } = vi.hoisted(() => ({ findTools: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    tool: { findMany: findTools },
    tutorial: { findMany: vi.fn(async () => []) },
    newsArticle: { findMany: vi.fn(async () => []) },
  }
}));
vi.mock("@/lib/ai-trends", () => ({
  getAiTrendBriefingSummaries: vi.fn(async () => []),
  localizeAiTrendBriefingView: vi.fn(),
}));
import {
  buildBrandSearchResult,
  buildPublicToolSearchWhere,
  mapPublicToolSearchType,
  normalizePublicSearchQuery,
  searchPublicContent,
} from "@/lib/public-search";

describe("public search", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("normalizes full-width names and finds split Chinese task terms", () => {
    expect(normalizePublicSearchQuery("ＭｉｎｉＭａｘ")).toBe("MiniMax");
    expect(buildPublicToolSearchWhere("数字人 口播")).toMatchObject({
      OR: expect.arrayContaining([
        expect.objectContaining({ AND: expect.any(Array) }),
      ]),
    });
  });

  it("ranks named English-visible models ahead of body matches even when they are not indexed", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/test");
    const model = { id: "model", slug: "local-minimax-example", name: "MiniMax 本地模型", englishName: null, shortDescription: "本地部署与测试", content: "", category: null, type: "ai_model" };
    findTools.mockResolvedValue([
      ...Array.from({ length: 12 }, (_, i) => ({
        ...model, id: `body-${i}`, slug: `body-${i}`, name: `其他模型 ${i}`, content: "支持 MiniMax 相关流程",
      })),
      model,
    ]);
    const results = await searchPublicContent("MiniMax", "en");
    expect(results[0]).toMatchObject({ id: "tool-model", type: "ai_model", href: "/en/ai-models/local-minimax-example" });
    expect(results).toHaveLength(8);
    expect(findTools).toHaveBeenCalledWith(expect.not.objectContaining({ take: 8 }));
  });
  it("normalizes whitespace and control characters without trusting raw query input", () => {
    expect(normalizePublicSearchQuery("  AI\u0000   tools\n guide  ")).toBe("AI tools guide");
    expect(normalizePublicSearchQuery("x".repeat(120))).toHaveLength(80);
    expect(normalizePublicSearchQuery(" \n\t ")).toBe("");
  });

  it("returns only the localized public brand page for matching brand queries", () => {
    expect(buildBrandSearchResult("恩禾", "zh")).toMatchObject({
      type: "brand",
      href: "/about",
    });
    expect(buildBrandSearchResult("ENHE", "en")).toMatchObject({
      type: "brand",
      href: "/en/about",
    });
    expect(buildBrandSearchResult("unrelated phrase", "zh")).toBeNull();
  });

  it("searches product names, categories, summaries, and body copy", () => {
    const where = JSON.stringify(buildPublicToolSearchWhere("voice"));

    expect(where).toContain('"name"');
    expect(where).toContain('"englishName"');
    expect(where).toContain('"category"');
    expect(where).toContain('"shortDescription"');
    expect(where).toContain('"content"');
  });

  it("labels search results using the published product type", () => {
    expect(mapPublicToolSearchType("software")).toBe("software");
    expect(mapPublicToolSearchType("ai_skill")).toBe("ai_skill");
    expect(mapPublicToolSearchType("ai_workflow")).toBe("ai_workflow");
    expect(mapPublicToolSearchType("ai_model")).toBe("ai_model");
    expect(mapPublicToolSearchType("comfyui_workflow")).toBe("comfyui_workflow");
    expect(mapPublicToolSearchType("online")).toBe("online");
  });
});
