import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  toolFindMany: vi.fn(),
  newsFindMany: vi.fn()
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    tool: {
      findMany: db.toolFindMany
    },
    newsArticle: {
      findMany: db.newsFindMany
    }
  }
}));

describe("public content canonical slug resolution", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/enhe_test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("resolves tool detail requests by raw or canonical slug", async () => {
    db.toolFindMany.mockResolvedValue([
      {
        id: "tool-1",
        slug: "ai-legacy",
        name: "AI语音生成",
        englishName: "AI Voice Generator - Flexible Edition"
      }
    ]);
    db.newsFindMany.mockResolvedValue([]);

    const { resolvePublicToolSlug } = await import("@/lib/public-content");

    await expect(resolvePublicToolSlug("ai-legacy")).resolves.toEqual({
      id: "tool-1",
      slug: "ai-legacy",
      canonicalSlug: "ai-voice-generator-flexible-edition"
    });
    await expect(resolvePublicToolSlug("ai-voice-generator-flexible-edition")).resolves.toEqual({
      id: "tool-1",
      slug: "ai-legacy",
      canonicalSlug: "ai-voice-generator-flexible-edition"
    });
  });

  it("resolves the protected voice tool URL after its title changes", async () => {
    const canonicalSlug = "local-ai-voice-generator-for-voiceover-materials";
    const tool = { id: "voice-tool", slug: "ai-ai", name: "本地 AI 语音生成", englishName: "Local AI Voice Generator | Windows Workspace for Narration and Multi-Character Audio" };
    db.toolFindMany.mockResolvedValue([tool]);
    const { resolvePublicToolSlug } = await import("@/lib/public-content");
    for (const slug of [tool.slug, canonicalSlug]) {
      await expect(resolvePublicToolSlug(slug)).resolves.toEqual({ id: tool.id, slug: tool.slug, canonicalSlug });
    }
  });

  it("resolves AI news detail requests by raw or canonical slug", async () => {
    db.toolFindMany.mockResolvedValue([]);
    db.newsFindMany.mockResolvedValue([
      {
        id: "news-1",
        slug: "ai-news-trend-insights-launch",
        title: "中文标题",
        englishTitle: "OpenAI Agent Workflow Update"
      }
    ]);

    const { resolvePublicNewsArticleSlug } = await import("@/lib/public-content");

    await expect(resolvePublicNewsArticleSlug("ai-news-trend-insights-launch")).resolves.toEqual({
      id: "news-1",
      slug: "ai-news-trend-insights-launch",
      canonicalSlug: "openai-agent-workflow-update"
    });
    await expect(resolvePublicNewsArticleSlug("openai-agent-workflow-update")).resolves.toEqual({
      id: "news-1",
      slug: "ai-news-trend-insights-launch",
      canonicalSlug: "openai-agent-workflow-update"
    });
  });

  it("resolves all four distinct articles while retaining the original permanent redirects", async () => {
    const articles = [
      { slug: "ai-3", title: "本地部署AI工具怎么选？", canonicalSlug: "local-ai-deployment-hardware-guide" },
      { slug: "how-to-choose-ai-tool-website", title: "AI工具站如何选择？", canonicalSlug: "how-to-choose-ai-tool-website" },
      { slug: "ai-7-2", title: "从只读权限到复核日志", canonicalSlug: "ai-agent-read-only-audit-workflow" },
      { slug: "ai-7", title: "从权限清单到人工复核", canonicalSlug: "ai-7" },
    ];
    db.newsFindMany.mockResolvedValue(articles.map(({ slug, title }) => ({ id: slug, slug, title })));
    const { resolvePublicNewsArticleSlug } = await import("@/lib/public-content");
    const { buildCanonicalAiNewsPath } = await import("@/lib/public-slugs");
    const { resolveAiNewsCanonicalSlug } = await import("@/lib/ai-news");
    const { default: config } = await import("../../next.config");
    const redirects = await config.redirects!();
    for (const article of articles) {
      const { slug, canonicalSlug } = article;
      expect(resolveAiNewsCanonicalSlug(article)).toBe(canonicalSlug);
      await expect(resolvePublicNewsArticleSlug(canonicalSlug)).resolves.toEqual({ id: slug, slug, canonicalSlug });
      for (const locale of ["zh", "en"] as const) {
        const path = buildCanonicalAiNewsPath(article, locale);
        expect(path).toBe(`${locale === "en" ? "/en" : ""}/ai-news/${canonicalSlug}`);
        expect(redirects.some(({ source }) => source === path)).toBe(false);
      }
    }
    for (const prefix of ["/ai-news/", "/en/ai-news/"]) {
      for (const [from, to] of [["ai-3", "how-to-choose-ai-tool-website"], ["ai-7-2", "ai-7"]]) {
        expect(redirects).toContainEqual({ source: prefix + from, destination: prefix + to, statusCode: 301 });
      }
    }
  });
});
