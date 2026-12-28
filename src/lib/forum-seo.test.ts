import type { Metadata } from "next";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { forumPost: { findFirst } } }));
vi.mock("@/components/public-site-chrome", () => ({ PublicSiteChrome: vi.fn() }));
vi.mock("@/components/forum/forum-ui", () => ({ ForumIndexContent: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/forum-data", () => ({ getForumPage: vi.fn() }));

describe("forum route metadata", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    findFirst.mockReset();
    vi.stubEnv("APP_URL", "https://www.enhe-tech.com.cn");
    vi.stubEnv("DATABASE_URL", "postgresql://unused-for-mocked-test");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it.each([
    { path: "@/app/(zh-public)/forum/page", locale: "zh" },
    { path: "@/app/en/forum/page", locale: "en" },
  ])("carries the selected category and page between the $locale forum and its alternate", async ({ path, locale }) => {
    const { getForumPage } = await import("@/lib/forum-data");
    vi.mocked(getForumPage).mockResolvedValueOnce({ posts: [], page: 2, totalPages: 3, total: 61 });
    const route = await import(path);
    const result = await route.default({ searchParams: Promise.resolve({ category: "question", page: "2" }) });
    expect(getForumPage).toHaveBeenCalledWith("question", locale, undefined, "2");
    expect(result.props.languageHrefs).toEqual({
      zh: "/forum?category=question&page=2", en: "/en/forum?category=question&page=2",
    });
    expect(result.props.children.props.pagination).toEqual({ page: 2, totalPages: 3, total: 61 });
  });

  it.each([
    { path: "@/app/(zh-public)/forum/page", canonical: "/forum?page=2" },
    { path: "@/app/en/forum/page", canonical: "/en/forum?page=2" },
  ])("keeps $canonical distinct from the first page in metadata", async ({ path, canonical }) => {
    const route = await import(path);
    const metadata: Metadata = await route.generateMetadata({ searchParams: Promise.resolve({ page: "2" }) });
    expect(metadata.alternates?.canonical).toBe(`https://www.enhe-tech.com.cn${canonical}`);
    expect(metadata.title).toContain("2");
  });

  it.each([
    { path: "@/app/(zh-public)/forum/page", locale: "zh", canonical: "/forum", title: "AI社区" },
    { path: "@/app/en/forum/page", locale: "en", canonical: "/en/forum", title: "AI Community" },
  ])("gives the $locale forum its own metadata and canonical without category parameters", async ({ path, canonical, title }) => {
    const route = await import(path);
    const metadata: Metadata = await route.generateMetadata({ searchParams: Promise.resolve({ category: "workflow" }) });
    expect(metadata.title).toContain(title);
    expect(metadata.description?.length).toBeGreaterThan(30);
    expect(metadata.alternates?.canonical).toBe(`https://www.enhe-tech.com.cn${canonical}`);
    expect(metadata.alternates?.languages).toEqual({
      "x-default": "https://www.enhe-tech.com.cn/forum",
      "zh-CN": "https://www.enhe-tech.com.cn/forum",
      "en-US": "https://www.enhe-tech.com.cn/en/forum",
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it.each([
    { path: "@/app/(zh-public)/forum/[postId]/page", locale: "zh", index: true },
    { path: "@/app/en/forum/[postId]/page", locale: "en", index: false },
  ])("uses approved post content and Chinese canonical for the $locale detail route", async ({ path, index }) => {
    findFirst.mockResolvedValue({ title: "AI 工作流实践", content: "我们用 AI 整理文档，\n  分享流程与使用经验。" });
    const route = await import(path);
    const metadata: Metadata = await route.generateMetadata({ params: Promise.resolve({ postId: "public-post" }) });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "public-post", status: "approved" },
      select: { title: true, content: true, isMemberOnly: true },
    });
    expect(metadata.title).toContain("AI 工作流实践");
    expect(metadata.description).toBe("我们用 AI 整理文档， 分享流程与使用经验。");
    expect(metadata.alternates?.canonical).toBe("https://www.enhe-tech.com.cn/forum/public-post");
    expect(metadata.alternates?.languages).not.toHaveProperty("en-US");
    expect(metadata.openGraph).toMatchObject({ locale: "zh_CN", url: "https://www.enhe-tech.com.cn/forum/public-post" });
    expect(metadata.robots).toEqual({ index, follow: true });
  });

  it("distinguishes shared articles from discussions without exposing editor syntax or link targets", async () => {
    const { generateForumPostMetadata } = await import("@/lib/forum-seo");
    const content = "**实践** [参考链接](https://example.org/private-path) [[media:upload-id]] " + "相同的公开资讯摘要。".repeat(20);
    findFirst.mockResolvedValueOnce({ title: "初次使用", content }).mockResolvedValueOnce({ title: "部署问题", content });
    const first = await generateForumPostMetadata("zh", "first");
    const second = await generateForumPostMetadata("zh", "second");
    expect(first.description).toContain("初次使用");
    expect(first.description).toContain("实践 参考链接");
    expect(first.description).not.toMatch(/private-path|https:|\*\*|upload-id/);
    expect(first.description).not.toBe(second.description);
  });

  it("keeps a members-only topic out of public metadata", async () => {
    findFirst.mockResolvedValue({ title: "Restricted heading", content: "Restricted body", isMemberOnly: true });
    const { generateMetadata } = await import("@/app/en/forum/[postId]/page");
    const metadata = await generateMetadata({ params: Promise.resolve({ postId: "vip-topic" }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify(metadata)).not.toMatch(/Restricted heading|Restricted body/);
  });

  it("does not expose or index an unavailable post", async () => {
    findFirst.mockResolvedValue(null);
    const { generateMetadata } = await import("@/app/(zh-public)/forum/[postId]/page");
    const metadata = await generateMetadata({ params: Promise.resolve({ postId: "private-post" }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.title).toContain("话题暂不可用");
  });

  it("does not query a database or claim a public post exists in a database-free preview", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { generateMetadata } = await import("@/app/en/forum/[postId]/page");
    const metadata = await generateMetadata({ params: Promise.resolve({ postId: "unverified-post" }) });
    expect(findFirst).not.toHaveBeenCalled();
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.title).toContain("Discussion unavailable");
  });

  it.each(["@/app/(zh-public)/forum/new/page", "@/app/en/forum/new/page"])("keeps the authoring route out of search: %s", async (path) => {
    const route = await import(path);
    const metadata: Metadata = await route.generateMetadata();
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
