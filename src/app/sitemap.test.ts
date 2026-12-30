import { beforeEach, describe, expect, it, vi } from "vitest";
import { legalPolicyUpdatedAt, legalSlugs } from "@/lib/legal";

const prismaMock = {
  tool: {
    findMany: vi.fn()
  },
  newsArticle: {
    findMany: vi.fn()
  },
  productDemo: {
    findMany: vi.fn()
  },
  forumPost: {
    findMany: vi.fn()
  }
};

vi.mock("@/lib/db", () => ({
  prisma: prismaMock
}));

const listingMock = vi.fn();
vi.mock("@/lib/public-content", () => ({ getPublicNewsListing: listingMock }));

describe("sitemap canonical URL contract", () => {
  beforeEach(() => {
    listingMock.mockReset();
    listingMock.mockImplementation(async ({ locale }) => {
      const rows = await prismaMock.newsArticle.findMany();
      const { isEnglishNewsArticleIndexable } = await import("@/lib/ai-news");
      return { articles: [], total: locale === "en" ? (rows ?? []).filter(isEnglishNewsArticleIndexable).length : (rows ?? []).length };
    });
    prismaMock.tool.findMany.mockReset();
    prismaMock.newsArticle.findMany.mockReset();
    prismaMock.productDemo.findMany.mockReset();
    prismaMock.productDemo.findMany.mockResolvedValue([]);
    prismaMock.forumPost.findMany.mockReset();
    prismaMock.forumPost.findMany.mockResolvedValue([]);
    process.env.APP_URL = "https://www.enhe-tech.com.cn";
    process.env.NEXT_PUBLIC_APP_URL = "https://www.enhe-tech.com.cn";
  });

  it("excludes the two empty project directories from the sitemap", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    expect(entries.some(({ url }) => new URL(url).pathname.endsWith("/projects-resources"))).toBe(false);
  });

  it("includes both topic collection indexes once with reciprocal language URLs", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    for (const path of ["/ai-news/topics", "/en/ai-news/topics"]) {
      const matches = entries.filter((entry) => entry.url === `https://www.enhe-tech.com.cn${path}`);
      expect(matches).toHaveLength(1);
      expect(matches[0]).not.toHaveProperty("lastModified");
      expect(matches[0].alternates?.languages).toEqual({
        "zh-CN": "https://www.enhe-tech.com.cn/ai-news/topics",
        "en-US": "https://www.enhe-tech.com.cn/en/ai-news/topics",
        "x-default": "https://www.enhe-tech.com.cn/ai-news/topics",
      });
    }
  });

  it("includes the canonical forum homepage exactly once without inventing lastModified", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const forumUrl = "https://www.enhe-tech.com.cn/forum";
    const forumEntries = entries.filter((entry) => entry.url === forumUrl);

    expect(forumEntries).toHaveLength(1);
    expect(forumEntries[0]).not.toHaveProperty("lastModified");
  });

  it("includes both forum lists and only public approved Chinese canonical post URLs with their real update time", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const updatedAt = new Date("2026-10-14T08:00:00.000Z");
    const rows = [
      { id: "approved-post", status: "approved", isMemberOnly: false, updatedAt },
      { id: "pending-post", status: "pending", isMemberOnly: false, updatedAt },
      { id: "rejected-post", status: "rejected", isMemberOnly: false, updatedAt },
      { id: "vip-post", status: "approved", isMemberOnly: true, updatedAt },
    ];
    prismaMock.forumPost.findMany.mockImplementation(async ({ where }) => rows.filter((row) => (
      row.status === where.status && (where.isMemberOnly === undefined || row.isMemberOnly === where.isMemberOnly)
    )));

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const forumEntries = entries.filter((entry) => new URL(entry.url).pathname.includes("/forum"));
    expect(forumEntries.map((entry) => entry.url)).toEqual([
      "https://www.enhe-tech.com.cn/forum",
      "https://www.enhe-tech.com.cn/en/forum",
      "https://www.enhe-tech.com.cn/forum/approved-post",
    ]);
    expect(prismaMock.forumPost.findMany).toHaveBeenCalledWith({
      where: { status: "approved", isMemberOnly: false }, select: { id: true, updatedAt: true },
    });
    expect(forumEntries[0].alternates?.languages?.["en-US"]).toBe("https://www.enhe-tech.com.cn/en/forum");
    expect(forumEntries[1].alternates?.languages?.["zh-CN"]).toBe("https://www.enhe-tech.com.cn/forum");
    expect(forumEntries[2].lastModified).toBe(updatedAt);
    expect(forumEntries[2].alternates?.languages).not.toHaveProperty("en-US");
  });

  it("omits hard-coded update dates from dynamic listing URLs without removing the URLs", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    for (const path of ["/software", "/ai-skills", "/ai-workflows", "/account-services", "/skill-learning", "/ai-news", "/product-demos", "/tutorials"]) {
      for (const prefix of ["", "/en"]) {
        const entry = entries.find((entry) => entry.url === `https://www.enhe-tech.com.cn${prefix}${path}`);
        expect(entry).toBeDefined();
        expect(entry).not.toHaveProperty("lastModified");
      }
    }
  });

  it("keeps both homepages discoverable without an unverified source-edit timestamp", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();

    for (const path of ["/", "/en"]) {
      const matches = entries.filter((entry) => entry.url === `https://www.enhe-tech.com.cn${path}`);
      expect(matches).toHaveLength(1);
      expect(matches[0]).not.toHaveProperty("lastModified");
      expect(matches[0].alternates?.languages).toEqual({
        "x-default": "https://www.enhe-tech.com.cn/",
        "zh-CN": "https://www.enhe-tech.com.cn/",
        "en-US": "https://www.enhe-tech.com.cn/en",
      });
    }

    expect(entries.find((entry) => entry.url === "https://www.enhe-tech.com.cn/about")?.lastModified)
      .toEqual(new Date("2026-12-26T00:00:00.000Z"));
  });

  it("uses the published policy revision date for both languages of the legal pages", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();

    for (const slug of legalSlugs) {
      for (const prefix of ["", "/en"]) {
        const entry = entries.find((item) => item.url === `https://www.enhe-tech.com.cn${prefix}/legal/${slug}`);
        expect(entry?.lastModified).toEqual(new Date(`${legalPolicyUpdatedAt}T00:00:00.000Z`));
      }
    }
  });

  it("includes both workflow directory routes exactly once with reciprocal language alternates", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    for (const [path, languagePath] of [["/ai-workflows", "/en/ai-workflows"], ["/en/ai-workflows", "/ai-workflows"]]) {
      const url = `https://www.enhe-tech.com.cn${path}`;
      const matches = entries.filter((entry) => entry.url === url);
      expect(matches).toHaveLength(1);
      expect(matches[0]).not.toHaveProperty("lastModified");
      expect(matches[0].alternates?.languages?.["zh-CN"]).toBe("https://www.enhe-tech.com.cn/ai-workflows");
      expect(matches[0].alternates?.languages?.["en-US"]).toBe("https://www.enhe-tech.com.cn/en/ai-workflows");
      expect(matches[0].alternates?.languages?.["x-default"]).toBe("https://www.enhe-tech.com.cn/ai-workflows");
      expect(languagePath).toMatch(/^\/(?:en\/)?ai-workflows$/);
    }
  });

  it("includes only public canonical routes and excludes private or legacy routes", async () => {
    prismaMock.tool.findMany.mockResolvedValue([
      {
        slug: "ai-legacy",
        name: "AI Voice Generator Flexible Edition",
        englishName: "AI Voice Generator Flexible Edition",
        shortDescription: "Generate voice content for production workflows.",
        content: "This AI voice generator helps teams create voice content, review export options, and connect audio work with practical production workflows.",
        type: "software",
        updatedAt: new Date("2026-06-19T01:02:03.000Z")
      },
      {
        slug: "chatgpt-support",
        name: "ChatGPT Account Service",
        englishName: "ChatGPT Account Service",
        shortDescription: "Account usage support and subscription guidance for ChatGPT.",
        content: "This account service page explains access guidance, subscription support, delivery notes, and compliance reminders for ChatGPT users.",
        type: "online",
        updatedAt: new Date("2026-06-18T01:02:03.000Z")
      },
      {
        slug: "prompt-course",
        name: "Prompt Engineering Course",
        englishName: "Prompt Engineering Course",
        shortDescription: "Learn prompt engineering through practical AI workflow lessons.",
        content: "This skill course helps learners build prompt engineering habits, evaluate examples, and apply AI workflows to repeatable work outcomes.",
        type: "skill_learning",
        updatedAt: new Date("2026-06-17T01:02:03.000Z")
      }
    ]);
    prismaMock.newsArticle.findMany.mockResolvedValue([
      {
        slug: "news-legacy",
        title: "AI Agents reshape daily workflows",
        englishTitle: "AI Agents reshape daily workflows",
        englishSummary: "A useful English summary that explains why this AI news matters for ENHE AI readers and teams.",
        englishContent: "AI agents are changing how teams connect tools, accounts, tutorials, and workflow automation. ".repeat(10),
        updatedAt: new Date("2026-06-16T01:02:03.000Z")
      }
    ]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain("https://www.enhe-tech.com.cn/");
    expect(urls).toContain("https://www.enhe-tech.com.cn/ai-news");
    expect(urls).toContain("https://www.enhe-tech.com.cn/software");
    expect(urls).toContain("https://www.enhe-tech.com.cn/ai-models");
    expect(urls).toContain("https://www.enhe-tech.com.cn/en/ai-models");
    expect(urls).toContain("https://www.enhe-tech.com.cn/account-services");
    expect(urls).toContain("https://www.enhe-tech.com.cn/skill-learning");
    expect(urls).not.toContain("https://www.enhe-tech.com.cn/skill-learning/ai-prompt-management");
    expect(urls).not.toContain("https://www.enhe-tech.com.cn/en/skill-learning/ai-prompt-management");
    expect(urls).toContain("https://www.enhe-tech.com.cn/online-tools/seo-geo-audit");
    expect(urls).toContain("https://www.enhe-tech.com.cn/en/online-tools/seo-geo-audit");
    expect(urls).toContain("https://www.enhe-tech.com.cn/software/ai-voice-generator-flexible-edition");
    expect(urls).toContain("https://www.enhe-tech.com.cn/account-services/chatgpt-support");
    expect(urls).toContain("https://www.enhe-tech.com.cn/skill-learning/prompt-course");
    expect(urls).toContain("https://www.enhe-tech.com.cn/ai-news/ai-agents-reshape-daily-workflows");

    for (const auditedIndexablePath of [
      "/ai-topics",
      "/ai-topics/ai-content-creation-tools",
      "/ai-topics/local-ai-deployment",
      "/build-your-own-x",
      "/ai-topics/ai-account-service-compliance",
      "/ai-topics/ai-skill-learning-path",
      "/product-paths/work-efficiency",
      "/product-demos/windows-ai-video-studio",
      "/product-paths/media-generation",
      "/product-demos/ai-video",
      "/product-demos/windows-ai-lumi",
      "/product-demos",
      "/en/ai-topics",
      "/en/build-your-own-x",
      "/en/ai-topics/ai-content-creation-tools",
      "/en/product-demos/windows-ai-lumi",
      "/en/product-demos/ai-video",
      "/en/product-paths/media-generation",
      "/en/product-paths/work-efficiency",
      "/en/product-demos",
      "/en/product-demos/windows-ai-video-studio",
      "/en/ai-topics/local-ai-deployment",
      "/en/ai-topics/ai-account-service-compliance",
      "/en/ai-topics/ai-skill-learning-path",
    ]) {
      expect(urls).toContain(
        `https://www.enhe-tech.com.cn${auditedIndexablePath}`,
      );
    }

    for (const forbidden of ["/admin", "/dashboard", "/user-center", "/login", "/register", "/checkout", "/orders", "/payment", "/api", "/tools/", "/product-paths/future-ai"]) {
      expect(urls.some((url) => url.includes(forbidden)), forbidden).toBe(false);
    }
    expect(
      urls.filter((url) => new URL(url).pathname.includes("/online-tools")),
    ).toEqual([
      "https://www.enhe-tech.com.cn/online-tools/seo-geo-audit",
      "https://www.enhe-tech.com.cn/en/online-tools/seo-geo-audit",
      "https://www.enhe-tech.com.cn/online-tools/table-cleaner",
      "https://www.enhe-tech.com.cn/online-tools/newyear-card",
      "https://www.enhe-tech.com.cn/en/online-tools/newyear-card",
    ]);
    for (const entry of entries.filter((entry) => entry.url.endsWith("/online-tools/newyear-card"))) {
      expect(entry.alternates?.languages).toEqual({
        "x-default": "https://www.enhe-tech.com.cn/online-tools/newyear-card",
        "zh-CN": "https://www.enhe-tech.com.cn/online-tools/newyear-card",
        "en-US": "https://www.enhe-tech.com.cn/en/online-tools/newyear-card",
      });
    }

    for (const machineReadable of [
      "/llms.txt",
      "/pricing.md",
      "/okf/index.md",
      "/okf/enhe-ai-overview.md",
      "/okf/ai-news/index.md",
      "/okf/software/index.md",
      "/okf/build-your-own-x/index.md",
      "/okf/account-services/index.md",
      "/okf/skill-learning/index.md",
    ]) {
      expect(
        urls.some((url) => url.endsWith(machineReadable)),
        machineReadable,
      ).toBe(false);
    }
  }, 15_000);

  it("keeps distinct news articles and their language alternates separate while merging true duplicates", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    const slugs = ["ai-3", "how-to-choose-ai-tool-website", "ai-7-2", "ai-7", "anolisa-ai", "anolisa-ai-2", "github-copilot-cli-ai", "github-copilot-cli-ai-2"];
    prismaMock.newsArticle.findMany.mockResolvedValue(slugs.map((slug) => ({
      slug,
      title: "资讯",
      englishTitle: "A practical guide to choosing AI tools",
      englishSummary: "A useful English summary that explains how to choose AI tool websites for daily work and teams.",
      englishContent: "Choosing an AI tool website requires checking positioning, tools, tutorials, account guidance, sources, and FAQ coverage. ".repeat(10),
      updatedAt: new Date("2026-06-25T10:20:43.395Z"),
    })));
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    for (const slug of ["local-ai-deployment-hardware-guide", "how-to-choose-ai-tool-website", "ai-agent-read-only-audit-workflow", "ai-7", "anolisa-ai", "github-copilot-cli-ai"]) {
      const zh = `https://www.enhe-tech.com.cn/ai-news/${slug}`;
      const en = `https://www.enhe-tech.com.cn/en/ai-news/${slug}`;
      for (const path of [zh, en]) {
        const matching = entries.filter(({ url }) => url === path);
        expect(matching, path).toHaveLength(1);
        expect(matching[0].alternates?.languages).toEqual({ "zh-CN": zh, "en-US": en, "x-default": zh });
      }
    }
    for (const slug of ["ai-3", "ai-7-2", "anolisa-ai-2", "github-copilot-cli-ai-2"]) {
      expect(entries.some(({ url }) => url.endsWith(`/ai-news/${slug}`))).toBe(false);
    }
  });

  it("deduplicates canonical loc entries when legacy and generated slugs collide", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([
      {
        slug: "how-to-choose-ai-tool-website",
        title: "AI工具站如何选择？",
        englishTitle: "How To Choose An AI Tool Website",
        englishSummary: "A useful English summary that explains how to choose AI tool websites for daily work and teams.",
        englishContent: "Choosing an AI tool website requires checking positioning, tools, tutorials, account guidance, sources, and FAQ coverage. ".repeat(10),
        updatedAt: new Date("2026-06-25T10:20:43.395Z")
      }
    ]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(new Set(urls).size).toBe(urls.length);
    expect(
      urls.filter((url) =>
        new URL(url).pathname === "/ai-news/how-to-choose-ai-tool-website",
      ),
    ).toHaveLength(1);
    expect(
      urls.filter((url) =>
        new URL(url).pathname === "/en/ai-news/how-to-choose-ai-tool-website",
      ),
    ).toHaveLength(1);
  });

  it("keeps root sitemap loc and hreflang alternates on the same canonical URL", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue([]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));
    const root = byUrl.get("https://www.enhe-tech.com.cn/");
    const englishRoot = byUrl.get("https://www.enhe-tech.com.cn/en");

    expect(root).toBeDefined();
    expect(root?.alternates?.languages?.["x-default"]).toBe(root?.url);
    expect(root?.alternates?.languages?.["zh-CN"]).toBe(root?.url);
    expect(englishRoot?.alternates?.languages?.["x-default"]).toBe(root?.url);
    expect(englishRoot?.alternates?.languages?.["zh-CN"]).toBe(root?.url);
  });

  it("only emits hreflang alternates for detail pages that have indexable localized content", async () => {
    prismaMock.tool.findMany.mockResolvedValue([
      {
        slug: "english-ready-app",
        name: "English Ready App",
        englishName: "English Ready App",
        shortDescription: "A complete English summary for productivity workflows.",
        content: "This complete English tool page explains practical AI workflows, use cases, access notes, pricing context, and how teams can evaluate the app before adding it to daily operations. It also covers setup requirements, supported file formats, collaboration features, export options, common troubleshooting steps, and the support channels available when users need help configuring the workspace for their own projects and recurring production tasks.",
        type: "software",
        updatedAt: new Date("2026-06-19T01:02:03.000Z")
      },
      {
        slug: "zh-only-app",
        name: "中文工具",
        englishName: null,
        shortDescription: "中文摘要",
        content: "中文正文内容",
        type: "software",
        updatedAt: new Date("2026-06-19T01:02:03.000Z")
      }
    ]);
    prismaMock.newsArticle.findMany.mockResolvedValue([
      {
        slug: "news-english-ready",
        title: "AI agents reshape workplace automation",
        englishTitle: "AI agents reshape workplace automation",
        englishSummary: "A useful English summary that explains why this AI news matters for ENHE AI readers.",
        englishContent: "AI agents are changing how teams connect tools, accounts, tutorials, and workflow automation. This article explains what changed, why it matters, and how readers can turn the signal into practical next steps for software, courses, and account service planning. ".repeat(10),
        updatedAt: new Date("2026-06-16T01:02:03.000Z")
      },
      {
        slug: "news-zh-only",
        title: "Local AI deployment update",
        englishTitle: "",
        englishSummary: "",
        englishContent: "",
        updatedAt: new Date("2026-06-16T01:02:03.000Z")
      }
    ]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));

    const englishReadyTool = byUrl.get("https://www.enhe-tech.com.cn/software/english-ready-app");
    expect(englishReadyTool?.alternates?.languages?.["en-US"]).toBe("https://www.enhe-tech.com.cn/en/software/english-ready-app");

    const zhOnlyTool = byUrl.get("https://www.enhe-tech.com.cn/software/zh-only-app");
    expect(zhOnlyTool?.alternates?.languages?.["zh-CN"]).toBe("https://www.enhe-tech.com.cn/software/zh-only-app");
    expect(zhOnlyTool?.alternates?.languages?.["en-US"]).toBeUndefined();
    expect(byUrl.has("https://www.enhe-tech.com.cn/en/software/zh-only-app")).toBe(false);

    const englishReadyNews = byUrl.get("https://www.enhe-tech.com.cn/ai-news/ai-agents-reshape-workplace-automation");
    expect(englishReadyNews?.alternates?.languages?.["en-US"]).toBe("https://www.enhe-tech.com.cn/en/ai-news/ai-agents-reshape-workplace-automation");

    const zhOnlyNews = byUrl.get("https://www.enhe-tech.com.cn/ai-news/local-ai-deployment-update");
    expect(zhOnlyNews?.alternates?.languages?.["zh-CN"]).toBe("https://www.enhe-tech.com.cn/ai-news/local-ai-deployment-update");
    expect(zhOnlyNews?.alternates?.languages?.["en-US"]).toBeUndefined();
    expect(byUrl.has("https://www.enhe-tech.com.cn/en/ai-news/local-ai-deployment-update")).toBe(false);
  });

  it("uses updatedAt as lastModified for database-backed tool and AI news URLs", async () => {
    const toolUpdatedAt = new Date("2026-06-19T03:04:05.000Z");
    const newsUpdatedAt = new Date("2026-06-18T03:04:05.000Z");

    prismaMock.tool.findMany.mockResolvedValue([
      {
        slug: "workflow-app",
        name: "Workflow AI App",
        englishName: "Workflow AI App",
        shortDescription: "A complete English summary for workflow automation.",
        content: "This workflow app page explains use cases, workflow fit, access notes, and practical evaluation guidance for teams adopting AI software.",
        type: "software",
        updatedAt: toolUpdatedAt
      }
    ]);
    prismaMock.newsArticle.findMany.mockResolvedValue([
      {
        slug: "agent-news",
        title: "Agent News",
        englishTitle: "Agent workflow launch",
        englishSummary: "A useful English summary that explains why this AI news matters for ENHE AI readers and teams.",
        englishContent: "Agent workflows connect daily tools, software, tutorials, and account services into practical automation. ".repeat(10),
        updatedAt: newsUpdatedAt
      }
    ]);

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));

    expect(byUrl.get("https://www.enhe-tech.com.cn/software/workflow-app")?.lastModified).toBe(toolUpdatedAt);
    expect(byUrl.get("https://www.enhe-tech.com.cn/ai-news/agent-news")?.lastModified).toBe(newsUpdatedAt);
  });

  it("includes stable Chinese and English AI news pagination URLs", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue(
      Array.from({ length: 10 }, (_, index) => ({
        slug: `news-${index + 1}`,
        title: `AI workflow update ${index + 1}`,
        englishTitle: `AI workflow update ${index + 1}`,
        englishSummary: "A useful English summary for AI workflow readers who want practical next steps and clear guidance.",
        englishContent: "This article explains AI workflow changes and practical next steps for users. ".repeat(14),
        updatedAt: new Date(`2026-06-${String(index + 1).padStart(2, "0")}T01:02:03.000Z`),
      })),
    );

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain("https://www.enhe-tech.com.cn/ai-news/page/2");
    expect(urls).toContain("https://www.enhe-tech.com.cn/en/ai-news/page/2");
    expect(urls.some((url) => url.includes("/ai-news?page="))).toBe(false);
    for (const path of ["/ai-news/page/2", "/en/ai-news/page/2"]) {
      const entry = entries.find((entry) => entry.url === `https://www.enhe-tech.com.cn${path}`);
      expect(entry).toBeDefined();
      expect(entry).not.toHaveProperty("lastModified");
    }
  });
  it("uses deduplicated listing totals so raw duplicates cannot create a nonexistent last page", async () => {
    prismaMock.tool.findMany.mockResolvedValue([]);
    prismaMock.newsArticle.findMany.mockResolvedValue(Array.from({ length: 19 }, (_, index) => ({
      slug: `raw-${index}`, title: `Raw ${index}`, englishTitle: `English article ${index}`,
      englishSummary: "This article explains a useful workflow for English readers with practical steps, sources, and checks.",
      englishContent: "A practical workflow explanation with clear steps and sources for English readers. ".repeat(10),
      updatedAt: new Date("2026-10-13T00:00:00Z"),
    })));
    listingMock.mockImplementation(async ({ locale }) => ({ articles: [], total: locale === "en" ? 9 : 18 }));
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap(); const urls = entries.map(entry => entry.url);
    expect(urls).toContain("https://www.enhe-tech.com.cn/ai-news/page/2");
    expect(urls).not.toContain("https://www.enhe-tech.com.cn/ai-news/page/3");
    expect(urls).not.toContain("https://www.enhe-tech.com.cn/en/ai-news/page/2");
    expect(entries.find(entry => entry.url.endsWith("/ai-news/page/2"))?.alternates?.languages).not.toHaveProperty("en-US");
    expect(listingMock).toHaveBeenCalledWith(expect.objectContaining({ locale: "en", take: 0 }));
  });

});
