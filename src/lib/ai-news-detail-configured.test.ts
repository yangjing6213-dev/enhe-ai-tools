import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const publicContent = vi.hoisted(() => ({
  getPublicNewsArticleBySlug: vi.fn(),
  resolvePublicNewsArticleSlug: vi.fn(),
}));
const prismaFixture = vi.hoisted(() => ({
  tool: { findMany: vi.fn(async () => []) },
  newsArticle: { findMany: vi.fn(async () => []) },
}));

vi.mock("@/lib/public-content", () => publicContent);
vi.mock("@/lib/db", () => ({ prisma: prismaFixture }));

import { AiNewsDetailPageShell, generateAiNewsDetailPageMetadata } from "@/app/ai-news/[slug]/page-shell";
import { generateAiNewsTopicsMetadata } from "@/app/ai-news/topics/page-shell";

const configuredArticle = {
  id: "configured-news",
  slug: "canonical-news",
  title: "已核验的 AI 工作流更新",
  subtitle: "一条用于 metadata fixture 的中文副标题",
  summary: "这是一条用于验证详情页 metadata 的中文摘要。",
  description: "这是一条用于验证详情页 metadata 的中文描述。",
  englishTitle: "How AI assistants improve daily workflows",
  englishSubtitle: "A configured metadata fixture",
  englishSummary:
    "This English summary explains how AI assistants improve daily workflows for teams and independent creators.",
  englishDescription:
    "This configured fixture describes a practical AI workflow update with enough context for indexable metadata.",
  content: "中文内容。",
  englishContent: Array.from(
    { length: 55 },
    () => "AI assistants help teams plan, review, and automate repeatable work.",
  ).join(" "),
  seoTitle: "AI 工作流更新",
  englishSeoTitle: "AI workflow update",
  seoDescription: "中文 SEO 描述。",
  englishSeoDescription: "A concise English SEO description for the configured fixture.",
  category: { name: "AI News" },
  coverImage: null,
  keyTakeaways: [],
  englishKeyTakeaways: [],
  impactNotes: null,
  englishImpactNotes: null,
  conclusion: null,
  englishConclusion: null,
  createdAt: new Date("2026-11-09T00:00:00Z"),
  updatedAt: new Date("2026-11-09T00:00:00Z"),
  publishedAt: new Date("2026-11-09T00:00:00Z"),
  author: "ENHE AI",
  readingTime: 3,
  viewCount: 0,
  tagLinks: [],
  relatedToolIds: [],
  relatedArticleIds: [],
};

describe("AI News detail configured metadata", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("prisma", prismaFixture);
    vi.stubEnv("DATABASE_URL", "postgresql://configured.invalid/enhe");
    vi.clearAllMocks();
    publicContent.resolvePublicNewsArticleSlug.mockResolvedValue({
      slug: "canonical-news",
      canonicalSlug: "canonical-news",
    });
    publicContent.getPublicNewsArticleBySlug.mockResolvedValue(
      configuredArticle,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["zh", "en"] as const)("marks only the takeaway wrapper static while retaining its inner cards (%s)", async (locale) => {
    publicContent.getPublicNewsArticleBySlug.mockResolvedValueOnce({
      ...configuredArticle,
      keyTakeaways: ["第一条核心看点", "第二条核心看点"],
      englishKeyTakeaways: ["First key takeaway", "Second key takeaway"],
    });
    const html = renderToStaticMarkup(await AiNewsDetailPageShell({ slug: "canonical-news", forceLocale: locale }));
    const staticSection = html.match(/<section\b[^>]*data-top-level-card-static="true"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";

    expect(staticSection).toContain(locale === "en" ? "First key takeaway" : "第一条核心看点");
    expect(staticSection).toContain(locale === "en" ? "Second key takeaway" : "第二条核心看点");
    expect(staticSection.match(/data-top-level-card-static/g)).toHaveLength(1);
    expect(staticSection).not.toContain("data-no-card-glow");
    expect(staticSection.match(/class="rounded-xl border /g)).toHaveLength(2);
  });

  it.each(["zh", "en"] as const)("matches the sitemap language codes on the %s topics index", (locale) => {
    const languages = generateAiNewsTopicsMetadata(locale).alternates?.languages;
    expect(languages).toEqual({
      "zh-CN": "https://www.enhe-tech.com.cn/ai-news/topics",
      "en-US": "https://www.enhe-tech.com.cn/en/ai-news/topics",
      "x-default": "https://www.enhe-tech.com.cn/ai-news/topics",
    });
  });

  it.each(["zh", "en"] as const)("repairs archived internal links and leaves other hosts alone (%s)", async (locale) => {
    const prefix = locale === "en" ? "/en" : "";
    const links = [
      `[AI提示词管理教程](${prefix}/skill-learning/ai-prompt-management)`,
      `[Guide](https://www.enhe-tech.com.cn${prefix}/ai-news/ai-3/)`,
      `[Source](${prefix}/ai-news/ai-3?from=guide#part)`,
      `[Legacy](${prefix}/software/lumios-personal-ai-companion)`,
      `[External](https://publisher.test${prefix}/skill-learning/ai-prompt-management)`,
    ].join("\n\n");
    publicContent.getPublicNewsArticleBySlug.mockResolvedValueOnce({
      ...configuredArticle,
      content: links,
      englishContent: configuredArticle.englishContent + "\n\n" + links,
    });
    const html = renderToStaticMarkup(await AiNewsDetailPageShell({ slug: "canonical-news", forceLocale: locale }));
    expect(html).not.toContain(`href="${prefix}/skill-learning/ai-prompt-management"`);
    expect(html).toContain(`href="${prefix}/skill-learning/high-frequency-ai-prompts-for-work-learning-and-teaching"`);
    expect(html).toContain(`href="${prefix}/ai-news/local-ai-deployment-hardware-guide"`);
    expect(html).toContain(`href="${prefix}/ai-news/local-ai-deployment-hardware-guide?from=guide#part"`);
    expect(html).toContain(`href="${prefix}/ai-news/chatbox-to-personal-ai-companion-desktop-execution"`);
    expect(html).toContain(`href="https://publisher.test${prefix}/skill-learning/ai-prompt-management"`);
  });

  it.each(["zh", "en"] as const)("renders safe stored sources in the article without duplicating inline links (%s)", async (locale) => {
    const inlineSource = "[Existing citation](https://publisher.test/existing)";
    const publicSource = "https://publisher.test/release?first=1&second=2";
    publicContent.getPublicNewsArticleBySlug.mockResolvedValueOnce({
      ...configuredArticle,
      content: configuredArticle.content + "\n\n**" + inlineSource + "**",
      englishContent: configuredArticle.englishContent + "\n\n**" + inlineSource + "**",
      externalSources: [
        { title: "Already cited", url: "https://PUBLISHER.test/existing" },
        { title: "Publisher notes <official>", url: publicSource },
        { title: "Duplicate source", url: publicSource },
        { title: "Unexpected protocol", url: "http://publisher.test/legacy" },
        { title: "Credentials in URL", url: "https://username:password@publisher.test/internal" },
      ],
    });

    const html = renderToStaticMarkup(await AiNewsDetailPageShell({ slug: "canonical-news", forceLocale: locale }));
    expect(html).toContain(locale === "en" ? ">Sources</h2>" : ">参考来源</h2>");
    expect(html).toContain('href="https://publisher.test/release?first=1&amp;second=2"');
    expect(html).toContain("Publisher notes &lt;official&gt;");
    expect(html.match(/href="https:\/\/publisher\.test\/existing"/g)).toHaveLength(1);
    expect(html).not.toContain("Already cited");
    expect(html).not.toContain("Duplicate source");
    expect(html).not.toContain("Unexpected protocol");
    expect(html).not.toContain("Credentials in URL");
  });

  it.each([
    ["ai-3", "local-ai-deployment-hardware-guide"],
    ["ai-7-2", "ai-agent-read-only-audit-workflow"],
  ])("uses the recovered %s article's own URLs across metadata and structured data", async (slug, canonicalSlug) => {
    publicContent.resolvePublicNewsArticleSlug.mockResolvedValue({ slug, canonicalSlug });
    publicContent.getPublicNewsArticleBySlug.mockResolvedValue({ ...configuredArticle, slug });
    for (const locale of ["zh", "en"] as const) {
      const url = `https://www.enhe-tech.com.cn${locale === "en" ? "/en" : ""}/ai-news/${canonicalSlug}`;
      const metadata = await generateAiNewsDetailPageMetadata(locale, canonicalSlug);
      expect(metadata.alternates?.canonical).toBe(url);
      expect(metadata.alternates?.languages?.[locale === "en" ? "en-US" : "zh-CN"]).toBe(url);
      expect(metadata.robots).toBeUndefined();
      const html = renderToStaticMarkup(await AiNewsDetailPageShell({ slug: canonicalSlug, forceLocale: locale }));
      expect(publicContent.getPublicNewsArticleBySlug).toHaveBeenCalledWith(slug);
      expect(html).toContain(`"@id":"${url}"`);
      expect(html).toContain(`"item":"${url}"`);
    }
  });

  it("resolves the canonical slug and returns indexable English metadata", async () => {
    const metadata = await generateAiNewsDetailPageMetadata(
      "en",
      "legacy-news",
    );

    expect(publicContent.resolvePublicNewsArticleSlug).toHaveBeenCalledWith(
      "legacy-news",
    );
    expect(publicContent.getPublicNewsArticleBySlug).toHaveBeenCalledWith(
      "canonical-news",
    );
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe(
      "https://www.enhe-tech.com.cn/en/ai-news/canonical-news",
    );
    expect(metadata.alternates?.languages?.["zh-CN"]).toBe(
      "https://www.enhe-tech.com.cn/ai-news/canonical-news",
    );
    expect(String(metadata.title)).toContain("AI workflow update");
    expect(String(metadata.description)).toContain("English SEO description");
  });

  it("keeps unknown configured slugs on fallback metadata without an article read", async () => {
    publicContent.resolvePublicNewsArticleSlug.mockResolvedValueOnce(null);

    const metadata = await generateAiNewsDetailPageMetadata(
      "zh",
      "missing-news",
    );

    expect(publicContent.resolvePublicNewsArticleSlug).toHaveBeenCalledWith(
      "missing-news",
    );
    expect(publicContent.getPublicNewsArticleBySlug).not.toHaveBeenCalled();
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe(
      "https://www.enhe-tech.com.cn/ai-news/missing-news",
    );
    expect(String(metadata.description)).toContain("关注 AI 工具");
  });

  it("keeps the resolved canonical fallback when the article lookup is empty", async () => {
    publicContent.getPublicNewsArticleBySlug.mockResolvedValueOnce(null);

    const metadata = await generateAiNewsDetailPageMetadata(
      "en",
      "legacy-news",
    );

    expect(publicContent.resolvePublicNewsArticleSlug).toHaveBeenCalledWith(
      "legacy-news",
    );
    expect(publicContent.getPublicNewsArticleBySlug).toHaveBeenCalledWith(
      "canonical-news",
    );
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe(
      "https://www.enhe-tech.com.cn/en/ai-news/canonical-news",
    );
    expect(String(metadata.description)).toContain("Track AI tools");
  });
});
