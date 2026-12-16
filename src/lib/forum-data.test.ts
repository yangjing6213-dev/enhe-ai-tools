import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  postCount: vi.fn(),
  postFindMany: vi.fn(),
  postFindFirst: vi.fn(),
  replyFindMany: vi.fn(),
  userHasVip: vi.fn(async (id?: string) => id === "member"),
  resolveAvatar: vi.fn(async (value?: string | null) => value ?? null),
}));

vi.mock("@/lib/db", () => ({ prisma: { forumPost: { count: mocks.postCount, findMany: mocks.postFindMany, findFirst: mocks.postFindFirst }, forumReply: { findMany: mocks.replyFindMany } } }));
vi.mock("@/lib/membership", () => ({ userHasVip: mocks.userHasVip }));
vi.mock("@/lib/user-avatar", () => ({ resolveUserAvatarSrc: mocks.resolveAvatar }));
vi.mock("@/lib/default-avatar", () => ({ getDefaultAvatar: vi.fn(() => "/avatar.webp") }));

import { buildForumReplyTree, getForumPage, getForumPost, getForumPosts } from "@/lib/forum-data";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/enhe_test");
  mocks.postFindMany.mockResolvedValue([]);
  mocks.postFindFirst.mockResolvedValue(null);
  mocks.replyFindMany.mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("forum pagination", () => {
  it("makes all approved topics reachable across pages, preserving the category and stable sort", async () => {
    const posts = Array.from({ length: 61 }, (_, id) => ({
      id: String(id), author: { id: "writer", nickname: "Test", avatar: null }, content: "test",
    }));
    mocks.postCount.mockResolvedValue(posts.length);
    mocks.postFindMany.mockImplementation(({ skip, take }) => posts.slice(skip, skip + take));
    const pages = await Promise.all(["1", "2", "3"].map(page => getForumPage("workflow", "en", undefined, page)));
    expect(pages.map(p => p.posts.length)).toEqual([30, 30, 1]);
    expect(pages.flatMap(p => p.posts.map(post => post.id))).toEqual(posts.map(post => post.id));
    expect(pages[2]).toMatchObject({ page: 3, totalPages: 3, total: 61 });
    const where = { status: "approved", category: "workflow" };
    expect(mocks.postCount).toHaveBeenCalledWith({ where });
    expect(mocks.postFindMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: 30, take: 30,
    }));
  });

  it("keeps stale and malformed page numbers within the available pages", async () => {
    mocks.postCount.mockResolvedValue(60);
    for (const raw of ["-1", "1.2", "2abc", "99"]) {
      const page = await getForumPage(undefined, "zh", undefined, raw);
      expect(page.page).toBe(raw === "99" ? 2 : 1);
      expect(page.totalPages).toBe(2);
    }
    vi.stubEnv("DATABASE_URL", "");
    expect(await getForumPage()).toEqual({ posts: [], page: 1, totalPages: 1, total: 0 });
  });
});

describe("forum reply tree", () => {
  it.each(["zh", "en"] as const)("routes model downloads through the product gate in %s without editing the stored topic", async (locale) => {
    const key = encodeURI("Sulphur-3正式开源/Sulphur-3 正式开源/qwen3vl_32b_minimax_h3_w4a8_int8down.safetensors");
    const raw = `https://download.enhe-tech.com.cn/${key}`;
    const content = `[编码器](${raw}) [参考](https://example.org/guide)`;
    const post = { id: "topic", title: "示例", content, author: { id: "writer", nickname: null, avatar: null } };
    mocks.postFindFirst.mockResolvedValue(post);
    mocks.postFindMany.mockResolvedValue([post]);
    for (const result of [await getForumPost(post.id, locale), ...(await getForumPosts(undefined, locale))]) {
      expect(result?.content).toContain("/download?asset=sulphur-encoder)");
      expect(result?.content).toContain("[参考](https://example.org/guide)");
      expect(result?.content).not.toContain(raw);
    }
    expect(post.content).toEqual(content);
    mocks.postFindFirst.mockResolvedValue({ ...post, isMemberOnly: true });
    expect((await getForumPost(post.id, locale))?.content).toMatch(/\]\(public:https:\/\/www\.enhe-tech\.com\.cn\/api\/tools\/\w+\/download\?asset=sulphur-encoder\)/u);
  });
  it("nests replies while leaving top-level replies in publication order", () => {
    const tree = buildForumReplyTree([
      { id: "reply-2", parentId: "reply-1", content: "child" },
      { id: "reply-1", parentId: null, content: "root" },
      { id: "reply-3", parentId: null, content: "second root" },
    ]);

    expect(tree.map((reply) => reply.id)).toEqual(["reply-1", "reply-3"]);
    expect(tree[0].children.map((reply) => reply.id)).toEqual(["reply-2"]);
  });

  it("does not surface orphaned replies whose parent is unavailable", () => {
    expect(buildForumReplyTree([{ id: "reply-1", parentId: "hidden-parent", content: "orphan" }])).toEqual([]);
  });

  it("only queries publicly approved posts and keeps the selected category", async () => {
    await getForumPosts("question", "en");
    expect(mocks.postFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "approved", category: "question" },
      take: 30,
    }));
  });

  it("returns empty public results without a database URL and does not query Prisma", async () => {
    vi.stubEnv("DATABASE_URL", "");

    await expect(getForumPosts()).resolves.toEqual([]);
    await expect(getForumPost("public-post")).resolves.toBeNull();
    expect(mocks.postFindMany).not.toHaveBeenCalled();
    expect(mocks.postFindFirst).not.toHaveBeenCalled();
    expect(mocks.replyFindMany).not.toHaveBeenCalled();
  });

  it("does not query replies for a post that is not public", async () => {
    expect(await getForumPost("pending-post")).toBeNull();
    expect(mocks.postFindFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "pending-post", status: "approved" } }));
    expect(mocks.replyFindMany).not.toHaveBeenCalled();
  });

  it.each([undefined, "regular", "expired-member"])("keeps VIP discussions readable without exposing downloads to %s", async (viewerId) => {
    const author = { id: "author", nickname: "Author", avatar: null };
    const vipTopic = {
      id: "vip-topic", isMemberOnly: true, title: "Guide", author, likes: [],
      content: "Read this **[download](https://private.test/file?a=secret)**\n\n提取码：9ZZ9\n\n[https://private.test](vip:https://private.test/label)\n\n```\nhttps://private.test/label\n```",
      attachments: [{ id: "image", kind: "image", originalName: "secret.webp" }],
    };
    mocks.postFindMany.mockResolvedValue([vipTopic, { ...vipTopic, id: "second" }]);
    mocks.postFindFirst.mockResolvedValue(vipTopic);
    mocks.replyFindMany.mockResolvedValue([
      { id: "r1", parentId: null, author, content: "Public reply", likes: [], attachments: [] },
      { id: "r2", parentId: "r1", author, content: "[file](/downloads/secret.zip)", likes: [], attachments: [] },
    ]);

    const cards = await getForumPosts(undefined, "en", viewerId);
    expect(cards.map(card => card.id)).toEqual(["vip-topic", "second"]);
    const detail = await getForumPost("vip-topic", "zh", viewerId);
    for (const data of [...cards, detail]) {
      expect(data).toMatchObject({ title: "Guide", vipPreview: true, content: expect.stringContaining("Read this **[download]") });
      expect(JSON.stringify(data)).not.toMatch(/private\.test|secret|9ZZ9/);
    }
    expect(detail?.replies[0].children[0].content).toContain("[file]");
  });

  it("keeps ordinary links and explicit public overrides but redacts every protected destination", async () => {
    const author = { id: "author", nickname: "Author", avatar: null };
    const content = [
      "**[官网](https://example.org/docs?a=1&b=2)** [站内](/ai-models/example)",
      "[下载示例](public:https://docs.test/download) [领取](vip:https://cloud.test/access?k=hidden)",
      "[下载](vip:/shared/hidden) [https://docs.test/download](public:https://docs.test/download)",
      "[/shared/hidden(2)](vip:/shared/hidden%282%29) https://cloud.test/access?k=hidden**Note**",
      "另见 **https://cloud.test/access?k=hidden**，地址 /shared/hidden。",
      "[点击前往](https://pan.quark.cn/s/hidden) [点击下载](https://custom.test/hidden)",
      "[文件](https://files.test/hidden.zip?key=x) [帮助](public:https://help.test/guide)",
      "| 标题 | 资源 |\n| --- | --- |\n| [教程](/guide) | [https://cloud.test/hidden](vip:https://cloud.test/hidden) |",
    ].join("\n\n");
    const topic = { id: "vip", title: "公开说明", isMemberOnly: true, author, content, likes: [] };
    mocks.postFindMany.mockResolvedValue([topic]);
    mocks.postFindFirst.mockResolvedValue(topic);
    mocks.replyFindMany.mockResolvedValue([{ id: "r", parentId: null, author, content: "[帮助](/faq) https://cloud.test/access?k=hidden [副本](https://cloud.test/access?k=hidden) [download](https://help.test/guide)" }]);
    const detail = await getForumPost("vip");
    for (const data of [...await getForumPosts(), detail]) {
      expect(JSON.stringify(data)).not.toContain("hidden");
      for (const url of ["https://example.org/docs?a=1&b=2", "/ai-models/example", "https://docs.test/download", "https://help.test/guide", "/guide"]) {
        expect(data?.content).toContain(url);
      }
    }
    expect(detail?.replies[0].content).toContain("/faq");
    expect(detail?.replies[0].content).not.toContain("help.test");
    expect(detail?.content).toContain("[帮助](public:https://help.test/guide)");
    expect(detail?.content).toContain("[https://docs.test/download](public:https://docs.test/download)");
  });

  it("masks pasted resource paths and formatted access codes throughout VIP previews", async () => {
    const author = { id: "author", nickname: "Author", avatar: null };
    const content = [
      "pan.quark.cn/s/protected", "/downloads/protected.zip", "[/downloads/protected.zip](/downloads/private)",
      "提取码：【aZZ1】", "**提取码**： bZZ2", "【提取码】cZZ3", "密码：`dZZ4`", "unrelated: funcs[i](value)",
    ].join("\n");
    mocks.postFindFirst.mockResolvedValue({ id: "vip", isMemberOnly: true, title: "Guide", author, content });
    mocks.replyFindMany.mockResolvedValue([{ id: "r1", parentId: null, author, content }]);

    const topic = await getForumPost("vip");
    for (const text of [topic?.content, topic?.replies[0].content]) {
      expect(text).not.toMatch(/protected|private|ZZ\d/);
      expect(text).toContain("funcs[i](value)");
    }
  });

  it("leaves free topic downloads unchanged without a membership lookup", async () => {
    const content = "[file](/downloads/public.zip)";
    mocks.postFindFirst.mockResolvedValue({ id: "free", isMemberOnly: false, content, author: { id: "author" } });
    expect(await getForumPost("free")).toMatchObject({ vipPreview: false, content });
    expect(mocks.userHasVip).not.toHaveBeenCalled();
  });

  it("returns the topic and replies for an active VIP", async () => {
    const author = { id: "author", nickname: "会员", avatar: null };
    mocks.postFindFirst.mockResolvedValue({ id: "vip-topic", isMemberOnly: true, content: "VIP 内容 [文件](https://private.test/download)", author, likes: [] });
    mocks.replyFindMany.mockResolvedValue([{ id: "reply", parentId: null, author, content: "VIP 回复", likes: [] }]);

    expect(await getForumPost("vip-topic", "zh", "member")).toMatchObject({
      vipPreview: false,
      content: "VIP 内容 [文件](https://private.test/download)",
      replies: [expect.objectContaining({ content: "VIP 回复" })],
    });
  });

  it("loads only the viewer's like state and attachment display metadata", async () => {
    mocks.postFindMany.mockResolvedValue([{ id: "post-1", author: { id: "author", nickname: "用户", avatar: null }, likes: [{ id: "like-1" }] }]);
    const posts = await getForumPosts(undefined, "zh", "viewer-1");
    expect(posts[0]).toMatchObject({ vipPreview: false, isLiked: true });
    expect(mocks.postFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        likes: expect.objectContaining({ where: { userId: "viewer-1" }, select: { id: true } }),
        attachments: expect.objectContaining({ where: { discardedAt: null }, select: { id: true, kind: true, mimeType: true, originalName: true } }),
      }),
    }));
  });

  it("counts approved nested replies together and preserves each viewer like state", async () => {
    const author = { id: "author", nickname: "用户", avatar: null };
    mocks.postFindFirst.mockResolvedValue({ id: "post-1", author, likes: [] });
    mocks.replyFindMany.mockResolvedValue([
      { id: "reply-1", parentId: null, author, content: "正文", likes: [] },
      { id: "reply-2", parentId: "reply-1", author, content: "子回复", likes: [{ id: "like-2" }] },
    ]);
    const post = await getForumPost("post-1", "zh", "viewer-1");
    expect(post).toMatchObject({
      vipPreview: false, replyCount: 2,
      replies: [expect.objectContaining({ children: [expect.objectContaining({ isLiked: true })] })],
    });
    expect(mocks.replyFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { postId: "post-1", status: "approved" } }));
  });

  it("preserves deleted reply context but excludes tombstones from counts", async () => {
    const author = { id: "author", nickname: "用户", avatar: null };
    mocks.postFindFirst.mockResolvedValue({ id: "post-1", author, likes: [] });
    mocks.replyFindMany.mockResolvedValue([
      { id: "deleted", parentId: null, author, content: "", likes: [], attachments: [], _count: { likes: 0 } },
      { id: "child", parentId: "deleted", author, content: "保留的后续回复", likes: [], attachments: [], _count: { likes: 0 } },
    ]);

    const post = await getForumPost("post-1", "zh");
    expect(post).toMatchObject({
      vipPreview: false, replyCount: 1,
      replies: [expect.objectContaining({ content: "", children: [expect.objectContaining({ content: "保留的后续回复" })] })],
    });
    expect(mocks.replyFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ attachments: expect.objectContaining({ where: { discardedAt: null } }) }),
    }));
  });

  it("excludes deleted reply bodies from topic-list counts", async () => {
    await getForumPosts();
    expect(mocks.postFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        _count: { select: { likes: true, shares: true, bookmarks: true, replies: { where: { status: "approved", content: { not: "" } } } } },
      }),
    }));
  });

  it("loads only the viewer's bookmark and real interaction counts for topic cards", async () => {
    mocks.postFindMany.mockResolvedValue([{ id: "post-1", author: { id: "author", nickname: "用户", avatar: null }, likes: [], bookmarks: [{ id: "bookmark-1" }], _count: { likes: 3, replies: 2, shares: 4, bookmarks: 5 } }]);
    const posts = await getForumPosts(undefined, "zh", "viewer-1");
    expect(posts[0]).toMatchObject({ isBookmarked: true, _count: { likes: 3, replies: 2, shares: 4, bookmarks: 5 } });
    expect(posts[0]).not.toHaveProperty("bookmarks");
    expect(mocks.postFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ bookmarks: { where: { userId: "viewer-1" }, select: { id: true }, take: 1 } }),
    }));
  });

  it("loads the same bookmark state and real counts on topic detail", async () => {
    mocks.postFindFirst.mockResolvedValue({ id: "post-1", author: { id: "author", nickname: "用户", avatar: null }, likes: [], bookmarks: [{ id: "bookmark-1" }], _count: { likes: 2, shares: 3, bookmarks: 4 } });
    const post = await getForumPost("post-1", "en", "viewer-1");
    expect(post).toMatchObject({ isBookmarked: true, _count: { likes: 2, shares: 3, bookmarks: 4 } });
    expect(post).not.toHaveProperty("bookmarks");
    expect(mocks.postFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ bookmarks: { where: { userId: "viewer-1" }, select: { id: true }, take: 1 }, _count: { select: { likes: true, shares: true, bookmarks: true } } }),
    }));
  });

  it("does not load any member's bookmark state for an anonymous viewer", async () => {
    mocks.postFindMany.mockResolvedValue([{ id: "post-1", author: { id: "author", nickname: "用户", avatar: null }, likes: [], bookmarks: [], _count: { likes: 0, replies: 0, shares: 0, bookmarks: 0 } }]);
    const posts = await getForumPosts();
    expect(posts[0]).toMatchObject({ vipPreview: false, isBookmarked: false });
    expect(mocks.postFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ bookmarks: { where: { userId: "" }, select: { id: true }, take: 1 } }),
    }));
  });
});
