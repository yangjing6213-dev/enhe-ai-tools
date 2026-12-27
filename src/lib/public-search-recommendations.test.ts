import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ prisma: { tool: { findMany } } }));
import { formatSearchPriceLabel, getPublicSearchRecommendations, getSearchEmptyRecommendations, hotSearchKeywords } from "./public-search-recommendations";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); findMany.mockReset(); });

describe("header product recommendations", () => {
  it("requests five published product suggestions in editorial order", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/enhe-test");
    findMany.mockResolvedValue([
      { id: "tool-1", slug: "test-tool", name: "测试工具", englishName: "Test Tool", type: "software", category: { name: "效率工具" } },
      { id: "skill-1", slug: "test-skill", name: "测试技能", englishName: "Test Skill", type: "ai_skill", category: null },
    ]);
    const result = await getPublicSearchRecommendations("en");
    expect(findMany).toHaveBeenCalledWith({
      where: { status: "published", type: { in: ["software", "ai_skill"] } },
      select: { id: true, slug: true, name: true, englishName: true, type: true, category: { select: { name: true } } },
      orderBy: [{ isHomeRecommended: "desc" }, { sortOrder: "asc" }, { id: "asc" }], take: 5,
    });
    expect(result.map(({ title, href }) => ({ title, href }))).toEqual([
      { title: "Test Tool", href: "/en/software/test-tool" },
      { title: "Test Skill", href: "/en/ai-skills/test-skill" },
    ]);
    expect((await getPublicSearchRecommendations("zh"))[0]).toMatchObject({ title: "测试工具", href: "/software/test-tool", category: "效率工具" });
  });

  it("does not invent recommendations without a database", async () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(await getPublicSearchRecommendations("zh")).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("keeps navigation usable on read failure without logging connection details", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/enhe-test");
    findMany.mockRejectedValue(new Error("private database detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getPublicSearchRecommendations("zh")).toEqual([]);
    expect(log).toHaveBeenCalledWith("[header-search] Product recommendations are temporarily unavailable.");
  });
});

describe("search empty recommendations", () => {
  it("returns hot products with description and price in popularity order", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/enhe-test");
    findMany.mockResolvedValue([
      { id: "t1", slug: "locmodel", name: "locmodel 本地部署", englishName: "locmodel", type: "software", shortDescription: "本地运行开源大模型", englishValueProposition: "Run open models locally", downloadPrice: "99.00", category: { name: "本地部署" } },
      { id: "t2", slug: "free-tool", name: "免费工具", englishName: "Free Tool", type: "software", shortDescription: "简介", englishValueProposition: null, downloadPrice: 0, category: null },
    ]);
    const zh = await getSearchEmptyRecommendations("zh");
    expect(findMany.mock.calls.at(-1)?.[0].orderBy).toEqual([
      { isHomeRecommended: "desc" }, { usageCount: "desc" }, { downloadCount: "desc" }, { sortOrder: "asc" }, { id: "asc" },
    ]);
    expect(zh[0]).toMatchObject({ description: "本地运行开源大模型", priceLabel: "¥99" });
    expect(zh[1].priceLabel).toBe("免费");
    const en = await getSearchEmptyRecommendations("en");
    expect(en[0]).toMatchObject({ description: "Run open models locally", priceLabel: "¥99" });
    expect(en[1].priceLabel).toBe("Free");
  });
  it("formats prices and provides localized hot keywords", () => {
    expect(formatSearchPriceLabel("19.90", "zh")).toBe("¥19.90");
    expect(hotSearchKeywords.zh).toContain("locmodel");
    expect(hotSearchKeywords.en).toContain("locmodel");
  });
});
