import { afterEach, describe, expect, it, vi } from "vitest";
import { wordsPrice } from "@/lib/words-2027/product";

const { findTools, findPosts } = vi.hoisted(() => ({
  findTools: vi.fn(),
  findPosts: vi.fn(async () => [] as unknown[]),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    tool: { findMany: findTools },
    forumPost: { findMany: findPosts },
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

  it("opens the photo letter editor from its new name in search results", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/test");
    findTools.mockResolvedValueOnce([{
      id: "photo-letter", slug: "newyear-card", name: "特别想对你说", englishName: "Just for You",
      shortDescription: `把你特别想对 TA 说的话，藏在这张电影票里。免费预览，生成分享链接每次 ${wordsPrice} 元，会员和原买断用户免费。`, content: "", category: null, type: "online",
    }]);
    const results = await searchPublicContent("特别想对你说", "zh");
    expect(results[0]).toMatchObject({ id: "tool-photo-letter", title: "特别想对你说", type: "online", href: "/online-tools/newyear-card" });
    expect(results[0].excerpt).toContain("生成分享链接每次 2 元");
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
    expect(results).toHaveLength(13);
    expect(findTools).toHaveBeenCalledWith(expect.not.objectContaining({ take: 8 }));
  });

  it("mixes in approved topic titles without querying bodies, downloads, or private attributes", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/test");
    findTools.mockResolvedValue(Array.from({ length: 35 }, (_, i) => ({
      id: String(i), slug: "example-" + i, name: "Qwen 模型 " + i, englishName: null,
      shortDescription: "本地部署与测试", content: "", category: null, type: "ai_model",
    })));
    findPosts.mockResolvedValueOnce([{
      id: "post-a", title: "Qwen_1%", category: "workflow", isMemberOnly: true, content: "secret",
    }]);
    const results = await searchPublicContent("Qwen_1%", "en");
    expect(findPosts).toHaveBeenLastCalledWith({
      where: { status: "approved", title: { contains: "Qwen\\_1\\%", mode: "insensitive" } },
      select: { id: true, title: true, category: true, isMemberOnly: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    expect(results).toHaveLength(36);
    expect(results[1]).toMatchObject({ type: "forum", title: "Qwen_1%", href: "/en/forum/post-a" });
    expect(results[1].excerpt).toContain("VIP");
    expect(JSON.stringify(results)).not.toContain("secret");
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
