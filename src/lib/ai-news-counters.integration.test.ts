import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { POST as recordView } from "@/app/api/ai-news/[slug]/view/route";
import { POST as saveFavorite } from "@/app/api/ai-news/[slug]/favorite/route";

const { resolvePublicNewsArticleSlug, getCurrentUser } = vi.hoisted(() => ({
  resolvePublicNewsArticleSlug: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/public-content", () => ({ resolvePublicNewsArticleSlug }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));

const url = process.env.AI_NEWS_COUNTERS_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || !/_test$/.test(parsed.pathname)) {
    throw new Error("News counter integration requires a dedicated local test database.");
  }
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
}

describe.skipIf(!url)("AI news counters preserve the editorial date", () => {
  const id = randomUUID();
  const userId = "news-test-user-" + id;
  const firstUpdate = new Date("2026-01-10T00:00:00Z");
  const editorUpdate = new Date("2026-07-10T00:00:00Z");
  const args = [new Request("https://example.test", { method: "POST" }), { params: Promise.resolve({ slug: id }) }] as const;
  const loadArticle = () => prisma.newsArticle.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    resolvePublicNewsArticleSlug.mockResolvedValue({ id });
    getCurrentUser.mockResolvedValue({ id: userId });
    await prisma.user.create({ data: { id: userId, passwordHash: "local-counter-fixture" } });
    await prisma.newsArticle.create({
      data: { id, title: "Counter fixture", slug: id, summary: "Counter fixture", content: "Counter fixture", status: "published", updatedAt: firstUpdate }
    });
  });
  afterAll(async () => {
    await prisma.newsArticle.deleteMany({ where: { id } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("increments each view and one favorite without changing the content timestamp", async () => {
    const responses = await Promise.all([
      ...Array.from({ length: 4 }, () => recordView(...args)),
      ...Array.from({ length: 4 }, () => saveFavorite(...args)),
    ]);
    expect(responses.map((response) => response.status)).toEqual(Array(8).fill(200));
    expect(await loadArticle()).toMatchObject({ updatedAt: firstUpdate, viewCount: 4, favoriteCount: 1 });
    expect(await prisma.newsArticleFavorite.count({ where: { articleId: id, userId } })).toBe(1);
  });

  it("preserves a concurrent editorial change and leaves archived articles alone", async () => {
    await Promise.all([
      recordView(...args),
      prisma.newsArticle.update({ where: { id }, data: { title: "Edited article", updatedAt: editorUpdate } }),
    ]);
    expect(await loadArticle()).toMatchObject({ title: "Edited article", updatedAt: editorUpdate, viewCount: 5 });
    await prisma.newsArticle.update({ where: { id }, data: { status: "archived", updatedAt: editorUpdate } });
    expect((await recordView(...args)).status).toBe(404);
    expect((await saveFavorite(...args)).status).toBe(404);
    expect(await loadArticle()).toMatchObject({ updatedAt: editorUpdate, viewCount: 5, favoriteCount: 1 });
  });
});
