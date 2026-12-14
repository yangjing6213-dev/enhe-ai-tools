import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userHasVip: vi.fn(),
  currentLocale: vi.fn(),
  requireUser: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  postCount: vi.fn(),
  postCreate: vi.fn(),
  postFindUnique: vi.fn(),
  postUpdateMany: vi.fn(),
  replyCount: vi.fn(),
  replyCreate: vi.fn(),
  replyFindUnique: vi.fn(),
  replyUpdateMany: vi.fn(),
  likeCount: vi.fn(),
  likeFindFirst: vi.fn(),
  likeCreate: vi.fn(),
  likeDelete: vi.fn(),
  bookmarkCreateMany: vi.fn(),
  bookmarkDeleteMany: vi.fn(),
  bookmarkFindUnique: vi.fn(),
  bookmarkCount: vi.fn(),
  shareCreateMany: vi.fn(),
  shareCount: vi.fn(),
  attachmentFindMany: vi.fn(),
  attachmentUpdateMany: vi.fn(),
  likeDeleteForReply: vi.fn(),
  writeAdminAuditLog: vi.fn(),
  getAuditContext: vi.fn(),
  auditCreate: vi.fn(),
  deleteStoredMedia: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/membership", () => ({ userHasVip: mocks.userHasVip }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.currentLocale }));
vi.mock("@/lib/db", () => ({
  prisma: {
    forumPost: { count: mocks.postCount, create: mocks.postCreate, findUnique: mocks.postFindUnique },
    forumReply: { count: mocks.replyCount, create: mocks.replyCreate, findUnique: mocks.replyFindUnique, updateMany: mocks.replyUpdateMany },
    forumLike: { count: mocks.likeCount, findFirst: mocks.likeFindFirst, create: mocks.likeCreate, deleteMany: mocks.likeDelete },
    forumBookmark: { createMany: mocks.bookmarkCreateMany, deleteMany: mocks.bookmarkDeleteMany, findUnique: mocks.bookmarkFindUnique, count: mocks.bookmarkCount },
    forumShare: { createMany: mocks.shareCreateMany, count: mocks.shareCount },
    forumAttachment: { findMany: mocks.attachmentFindMany, updateMany: mocks.attachmentUpdateMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/forum-media-storage", () => ({ deleteForumMediaStoredFile: mocks.deleteStoredMedia }));
vi.mock("@/lib/admin-audit", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/admin-audit")>(),
  writeAdminAuditLog: mocks.writeAdminAuditLog,
  getAdminAuditRequestContext: mocks.getAuditContext,
}));

import { createForumPostAction, createForumReplyAction, deleteForumPostAction, deleteForumReplyAction, recordForumShareAction, setForumBookmarkAction, toggleForumLikeAction } from "@/app/forum/actions";

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe("forum member actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.userHasVip.mockResolvedValue(false);
    mocks.currentLocale.mockResolvedValue("zh");
    mocks.requireUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.postCount.mockResolvedValue(0);
    mocks.replyCount.mockResolvedValue(0);
    mocks.likeCount.mockResolvedValue(0);
    mocks.postCreate.mockResolvedValue({ id: "post-1" });
    mocks.postFindUnique.mockResolvedValue({ status: "approved" });
    mocks.postUpdateMany.mockResolvedValue({ count: 1 });
    mocks.getAuditContext.mockResolvedValue({ ip: "127.0.0.1", userAgent: "forum-test" });
    mocks.auditCreate.mockResolvedValue({ id: "audit-1" });
    mocks.replyCreate.mockResolvedValue({ id: "reply-1" });
    mocks.replyFindUnique.mockResolvedValue(null);
    mocks.replyUpdateMany.mockResolvedValue({ count: 1 });
    mocks.likeFindFirst.mockResolvedValue(null);
    mocks.likeCreate.mockResolvedValue({ id: "like-1" });
    mocks.likeDelete.mockResolvedValue({ count: 1 });
    mocks.bookmarkCreateMany.mockResolvedValue({ count: 1 });
    mocks.bookmarkDeleteMany.mockResolvedValue({ count: 1 });
    mocks.bookmarkFindUnique.mockResolvedValue(null);
    mocks.bookmarkCount.mockResolvedValue(0);
    mocks.shareCreateMany.mockResolvedValue({ count: 1 });
    mocks.shareCount.mockResolvedValue(0);
    mocks.attachmentFindMany.mockResolvedValue([]);
    mocks.attachmentUpdateMany.mockResolvedValue({ count: 1 });
    mocks.likeDeleteForReply.mockResolvedValue({ count: 0 });
    mocks.deleteStoredMedia.mockResolvedValue(true);
    mocks.transaction.mockImplementation(async (run) => run({
      forumPost: { create: mocks.postCreate, updateMany: mocks.postUpdateMany },
      forumReply: { create: mocks.replyCreate, updateMany: mocks.replyUpdateMany },
      forumLike: { deleteMany: mocks.likeDeleteForReply },
      forumAttachment: { findMany: mocks.attachmentFindMany, updateMany: mocks.attachmentUpdateMany },
      adminAuditLog: { create: mocks.auditCreate },
    }));
  });

  it("requires login and publishes new posts immediately", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(createForumPostAction(form({ category: "question", title: "求助", content: "如何开始？" }))).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.postCreate).not.toHaveBeenCalled();

    await createForumPostAction(form({ category: "question", title: "求助", content: "如何开始？" }));
    expect(mocks.postCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ authorId: "user-1", status: "approved", title: "求助" }) });
  });

  it("rejects a members-only post setting from a regular account", async () => {
    await expect(createForumPostAction(form({
      category: "question", title: "新话题", content: "[领取](vip:https://test.org/download)",
    }))).rejects.toThrow("FORUM_VISIBILITY_FORBIDDEN");
    await expect(createForumPostAction(form({
      category: "question", title: "新话题", content: "正文内容", isMemberOnly: "true",
    }))).rejects.toThrow("FORUM_VISIBILITY_FORBIDDEN");
    expect(mocks.postCreate).not.toHaveBeenCalled();
  });

  it("records a members-only publication made by an administrator", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin" });
    await createForumPostAction(form({
      category: "question", title: "会员话题", content: "正文内容", isMemberOnly: "true",
    }));

    expect(mocks.postCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ isMemberOnly: true }) });
    expect(mocks.auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ targetId: "post-1", action: "forum.post.published" }) });
  });

  it("requires active VIP status to reply to a members-only topic", async () => {
    mocks.postFindUnique.mockResolvedValue({ status: "approved", isMemberOnly: true });
    const data = form({ postId: "vip-topic", content: "回复内容" });
    await expect(createForumReplyAction(data)).rejects.toThrow("FORUM_POST_NOT_AVAILABLE");
    expect(mocks.replyCreate).not.toHaveBeenCalled();

    mocks.userHasVip.mockResolvedValue(true);
    await createForumReplyAction(data);
    expect(mocks.replyCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ postId: "vip-topic" }) });
  });

  it("requires an approved post and publishes replies immediately", async () => {
    const data = form({ postId: "post-1", content: "我也想了解。" });
    mocks.postFindUnique.mockResolvedValueOnce({ status: "pending" });
    await expect(createForumReplyAction(data)).rejects.toThrow("FORUM_POST_NOT_AVAILABLE");
    expect(mocks.replyCreate).not.toHaveBeenCalled();

    mocks.postFindUnique.mockResolvedValueOnce({ status: "approved" });
    await createForumReplyAction(data);
    expect(mocks.replyCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ postId: "post-1", authorId: "user-1", status: "approved" }) });
  });

  it("rejects attachments owned by another member before creating a post", async () => {
    const data = form({ category: "showcase", title: "我的作品", content: "作品说明" });
    data.append("attachmentIds", "attachment-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "attachment-1", authorId: "other-user", kind: "image", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date() }]);
    await expect(createForumPostAction(data)).rejects.toThrow("FORUM_INVALID_ATTACHMENTS");
    expect(mocks.postCreate).not.toHaveBeenCalled();
  });

  it("publishes a long topic with twenty images and a video in one transaction", async () => {
    const content = "这是一段用于验证完整保存的长正文。".repeat(1000);
    const data = form({ category: "showcase", title: "我的作品", content });
    const images = Array.from({ length: 20 }, (_, index) => ({ id: `image-${index}`, kind: "image" }));
    const attachments = [...images, { id: "video-1", kind: "video" }].map((media) => ({
      ...media, authorId: "user-1", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date(),
    }));
    const ids = attachments.map(({ id }) => id);
    for (const id of ids) data.append("attachmentIds", id);
    mocks.attachmentFindMany.mockResolvedValue(attachments);
    mocks.attachmentUpdateMany.mockResolvedValue({ count: 21 });

    await createForumPostAction(data);

    expect(mocks.transaction).toHaveBeenCalled();
    expect(mocks.attachmentUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ authorId: "user-1", postId: null, replyId: null, discardedAt: null, id: { in: ids } }),
      data: { postId: "post-1" },
    }));
    expect(mocks.postCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ status: "approved", content }) });
  });

  it("stores an uploaded image as the topic cover", async () => {
    const data = form({ category: "showcase", title: "我的作品", content: "作品说明", coverAttachmentId: "cover-1" });
    data.append("attachmentIds", "cover-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "cover-1", authorId: "user-1", kind: "image", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date() }]);

    await createForumPostAction(data);

    expect(mocks.postCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ coverAttachmentId: "cover-1" }) });
  });

  it("rejects a cover that is not one of the uploaded topic images", async () => {
    const data = form({ category: "showcase", title: "我的作品", content: "作品说明", coverAttachmentId: "other-file" });
    data.append("attachmentIds", "cover-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "cover-1", authorId: "user-1", kind: "image", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date() }]);

    await expect(createForumPostAction(data)).rejects.toThrow("FORUM_INVALID_COVER_ATTACHMENT");
    expect(mocks.postCreate).not.toHaveBeenCalled();
  });

  it("rejects video uploads and more than four images on a reply", async () => {
    const video = form({ postId: "post-1", content: "看这个作品" });
    video.append("attachmentIds", "video-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "video-1", authorId: "user-1", kind: "video", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date() }]);
    await expect(createForumReplyAction(video)).rejects.toThrow("FORUM_INVALID_ATTACHMENTS");
    const tooMany = form({ postId: "post-1", content: "作品图片" });
    for (let index = 0; index < 5; index += 1) tooMany.append("attachmentIds", `image-${index}`);
    await expect(createForumReplyAction(tooMany)).rejects.toThrow("FORUM_INVALID_ATTACHMENTS");
    expect(mocks.replyCreate).not.toHaveBeenCalled();
  });

  it("rejects an upload claimed by a concurrent submission", async () => {
    const data = form({ category: "showcase", title: "我的作品", content: "作品说明" });
    data.append("attachmentIds", "attachment-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "attachment-1", authorId: "user-1", kind: "image", fileSize: 1024, postId: null, replyId: null, discardedAt: null, createdAt: new Date() }]);
    mocks.attachmentUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(createForumPostAction(data)).rejects.toThrow("FORUM_INVALID_ATTACHMENTS");
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.attachmentFindMany).toHaveBeenCalledWith({ where: expect.objectContaining({ discardedAt: null }) });
    expect(mocks.attachmentUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ discardedAt: null }) }));
  });

  it.each(["post", "reply"])("rejects discarded drafts during %s submission even if a stale read returned them", async (surface) => {
    const data = form(surface === "post" ? { category: "showcase", title: "我的作品", content: "作品说明" } : { postId: "post-1", content: "作品说明" });
    data.append("attachmentIds", "attachment-1");
    mocks.attachmentFindMany.mockResolvedValue([{ id: "attachment-1", authorId: "user-1", kind: "image", fileSize: 1024, postId: null, replyId: null, discardedAt: new Date(), createdAt: new Date() }]);
    await expect(surface === "post" ? createForumPostAction(data) : createForumReplyAction(data)).rejects.toThrow("FORUM_INVALID_ATTACHMENTS");
    expect(mocks.postCreate).not.toHaveBeenCalled();
    expect(mocks.replyCreate).not.toHaveBeenCalled();
  });

  it("requires login for replies and likes", async () => {
    mocks.requireUser.mockRejectedValue(new Error("UNAUTHORIZED"));
    await expect(createForumReplyAction(form({ postId: "post-1", content: "回复内容" }))).rejects.toThrow("UNAUTHORIZED");
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.replyCreate).not.toHaveBeenCalled();
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("requires login before deleting a topic", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(deleteForumPostAction(form({ postId: "post-1" }))).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.postUpdateMany).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("denies topic deletion to ordinary members, including the author", async () => {
    await expect(deleteForumPostAction(form({ postId: "post-1" }))).rejects.toThrow("FORUM_POST_DELETE_FORBIDDEN");
    expect(mocks.postFindUnique).not.toHaveBeenCalled();
    expect(mocks.postUpdateMany).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("hides an approved topic and audits it in the same transaction while preserving replies and media", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    await deleteForumPostAction(form({ postId: "post-1" }));

    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.postUpdateMany).toHaveBeenCalledWith({ where: { id: "post-1", status: "approved" }, data: { status: "rejected" } });
    expect(mocks.auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      adminId: "admin-1", action: "forum.post.delete", targetType: "forum_post", targetId: "post-1",
      metadata: { previousStatus: "approved", status: "rejected" }, ip: "127.0.0.1", userAgent: "forum-test",
    }) });
    expect(mocks.replyUpdateMany).not.toHaveBeenCalled();
    expect(mocks.attachmentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.deleteStoredMedia).not.toHaveBeenCalled();
    expect(mocks.likeDeleteForReply).not.toHaveBeenCalled();
    for (const path of ["/forum", "/en/forum", "/forum/post-1", "/en/forum/post-1", "/admin/forum", "/sitemap.xml"]) {
      expect(mocks.revalidatePath).toHaveBeenCalledWith(path);
    }
    expect(mocks.redirect).toHaveBeenCalledWith("/forum?postDeleted=1");
  });

  it("returns administrators to the English list after deletion from the English forum", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    mocks.currentLocale.mockResolvedValueOnce("en");
    await deleteForumPostAction(form({ postId: "post-1" }));
    expect(mocks.redirect).toHaveBeenCalledWith("/en/forum?postDeleted=1");
  });

  it("rejects an invalid topic id before writing", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    await expect(deleteForumPostAction(form({ postId: " " }))).rejects.toThrow("FORUM_INVALID_TARGET");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not report a missing or already hidden topic as deleted", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    mocks.postUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(deleteForumPostAction(form({ postId: "post-1" }))).rejects.toThrow("FORUM_POST_NOT_AVAILABLE");
    expect(mocks.auditCreate).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("does not announce deletion when its audit transaction fails", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    mocks.auditCreate.mockRejectedValueOnce(new Error("audit unavailable"));
    await expect(deleteForumPostAction(form({ postId: "post-1" }))).rejects.toThrow("audit unavailable");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("lets an author delete their reply while preserving a tombstone and cleaning its media", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({
      id: "reply-1", postId: "post-1", authorId: "user-1", status: "approved",
      content: "要删除的回复", post: { status: "approved" },
      attachments: [{ id: "attachment-1", filePath: "/uploads/forum-media/reply.webp" }],
    });

    await deleteForumReplyAction(form({ replyId: "reply-1" }));

    expect(mocks.replyUpdateMany).toHaveBeenCalledWith({
      where: { id: "reply-1", authorId: "user-1", status: "approved" },
      data: { content: "" },
    });
    expect(mocks.likeDeleteForReply).toHaveBeenCalledWith({ where: { replyId: "reply-1" } });
    expect(mocks.deleteStoredMedia).toHaveBeenCalledWith("/uploads/forum-media/reply.webp");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/forum/post-1");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/en/forum/post-1");
  });

  it("denies a member from deleting another member's reply", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({
      id: "reply-1", postId: "post-1", authorId: "other-user", status: "approved",
      content: "他人的回复", post: { status: "approved" }, attachments: [],
    });

    await expect(deleteForumReplyAction(form({ replyId: "reply-1" }))).rejects.toThrow("FORUM_REPLY_DELETE_FORBIDDEN");
    expect(mocks.replyUpdateMany).not.toHaveBeenCalled();
  });

  it("allows administrators to delete any reply", async () => {
    mocks.requireUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    mocks.replyFindUnique.mockResolvedValueOnce({
      id: "reply-1", postId: "post-1", authorId: "other-user", status: "approved",
      content: "他人的回复", post: { status: "approved" }, attachments: [],
    });

    await deleteForumReplyAction(form({ replyId: "reply-1" }));

    expect(mocks.replyUpdateMany).toHaveBeenCalledWith({
      where: { id: "reply-1", status: "approved" },
      data: { content: "" },
    });
    expect(mocks.writeAdminAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: "forum.reply.delete", targetId: "reply-1" }));
  });

  it("rejects cross-post replies and nesting beyond five levels", async () => {
    mocks.postFindUnique.mockResolvedValueOnce({ status: "approved" });
    mocks.replyFindUnique.mockResolvedValueOnce({ id: "reply-1", postId: "other-post", parentId: null, status: "approved", content: "有效回复" });
    await expect(createForumReplyAction(form({ postId: "post-1", parentId: "reply-1", content: "跨帖回复" }))).rejects.toThrow("FORUM_PARENT_NOT_AVAILABLE");

    mocks.postFindUnique.mockResolvedValueOnce({ status: "approved" });
    mocks.replyFindUnique.mockResolvedValue({ id: "reply", postId: "post-1", parentId: "reply-parent", status: "approved", content: "有效回复" });
    await expect(createForumReplyAction(form({ postId: "post-1", parentId: "reply", content: "第六层" }))).rejects.toThrow("FORUM_REPLY_DEPTH_LIMIT");
    expect(mocks.replyCreate).not.toHaveBeenCalled();
  });

  it("does not allow a new reply to target a deleted reply", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({ id: "deleted-reply", postId: "post-1", parentId: null, status: "approved", content: "" });
    await expect(createForumReplyAction(form({ postId: "post-1", parentId: "deleted-reply", content: "继续回复" }))).rejects.toThrow("FORUM_PARENT_NOT_AVAILABLE");
    expect(mocks.replyCreate).not.toHaveBeenCalled();
  });

  it("toggles likes only for approved posts", async () => {
    mocks.postFindUnique.mockResolvedValueOnce({ status: "pending" });
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).rejects.toThrow("FORUM_CONTENT_NOT_AVAILABLE");
    expect(mocks.likeCreate).not.toHaveBeenCalled();

    mocks.postFindUnique.mockResolvedValueOnce({ status: "approved" });
    mocks.likeFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "like-1" });
    mocks.likeCount.mockResolvedValueOnce(0).mockResolvedValueOnce(3);
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).resolves.toEqual({ liked: true, count: 3 });
    expect(mocks.likeCreate).toHaveBeenCalledWith({ data: { userId: "user-1", postId: "post-1" } });
  });

  it("does not accept likes for deleted reply tombstones", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({ status: "approved", postId: "post-1", content: "", post: { status: "approved" } });
    await expect(toggleForumLikeAction(form({ replyId: "deleted-reply" }))).rejects.toThrow("FORUM_CONTENT_NOT_AVAILABLE");
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("does not accept likes for a reply whose topic was deleted", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({ status: "approved", postId: "post-1", content: "保留的回复", post: { status: "rejected" } });
    await expect(toggleForumLikeAction(form({ replyId: "reply-1" }))).rejects.toThrow("FORUM_CONTENT_NOT_AVAILABLE");
    expect(mocks.likeCreate).not.toHaveBeenCalled();
    expect(mocks.likeDelete).not.toHaveBeenCalled();
  });

  it("still allows likes for a reply in a public topic", async () => {
    mocks.replyFindUnique.mockResolvedValueOnce({ status: "approved", postId: "post-1", content: "公开回复", post: { status: "approved" } });
    await expect(toggleForumLikeAction(form({ replyId: "reply-1" }))).resolves.toEqual({ liked: false, count: 0 });
    expect(mocks.replyFindUnique).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ post: { select: { status: true, isMemberOnly: true } } }),
    }));
    expect(mocks.likeCreate).toHaveBeenCalledWith({ data: { userId: "user-1", replyId: "reply-1" } });
  });

  it("removes an existing like when the member selects it again", async () => {
    mocks.likeFindFirst.mockResolvedValueOnce({ id: "like-1" });
    mocks.likeCount.mockResolvedValueOnce(2);
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).resolves.toEqual({ liked: false, count: 2 });
    expect(mocks.likeDelete).toHaveBeenCalledWith({ where: { id: "like-1", userId: "user-1" } });
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("returns the actual remaining like when another tab replaces the unlike target", async () => {
    mocks.likeFindFirst.mockResolvedValueOnce({ id: "old-like" }).mockResolvedValueOnce({ id: "new-like" });
    mocks.likeDelete.mockResolvedValueOnce({ count: 0 });
    mocks.likeCount.mockResolvedValueOnce(3);
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).resolves.toEqual({ liked: true, count: 3 });
    expect(mocks.likeFindFirst).toHaveBeenLastCalledWith({ where: { userId: "user-1", postId: "post-1" }, select: { id: true } });
  });

  it("returns unliked if another tab removes the newly created like", async () => {
    mocks.likeFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    mocks.likeCount.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await expect(toggleForumLikeAction(form({ postId: "post-1" }))).resolves.toEqual({ liked: false, count: 0 });
  });

  it("requires a fresh login for every bookmark and share write", async () => {
    mocks.requireUser.mockRejectedValue(new Error("UNAUTHORIZED"));
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "true" }))).rejects.toThrow("UNAUTHORIZED");
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "false" }))).rejects.toThrow("UNAUTHORIZED");
    await expect(recordForumShareAction(form({ postId: "post-1" }))).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.requireUser).toHaveBeenCalledTimes(3);
    expect(mocks.bookmarkCreateMany).not.toHaveBeenCalled();
    expect(mocks.bookmarkDeleteMany).not.toHaveBeenCalled();
    expect(mocks.shareCreateMany).not.toHaveBeenCalled();
  });

  it.each(["pending", "rejected", null])("refuses new bookmarks and shares for an unavailable topic (%s)", async (status) => {
    mocks.postFindUnique.mockResolvedValue(status ? { status } : null);
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "true" }))).rejects.toThrow("FORUM_CONTENT_NOT_AVAILABLE");
    await expect(recordForumShareAction(form({ postId: "post-1" }))).rejects.toThrow("FORUM_CONTENT_NOT_AVAILABLE");
    expect(mocks.bookmarkCreateMany).not.toHaveBeenCalled();
    expect(mocks.shareCreateMany).not.toHaveBeenCalled();
  });

  it("validates the topic and explicit bookmark state before writing", async () => {
    for (const postId of ["", "../post", "a".repeat(101)]) {
      await expect(setForumBookmarkAction(form({ postId, bookmarked: "true" }))).rejects.toThrow("FORUM_INVALID_TARGET");
      await expect(recordForumShareAction(form({ postId }))).rejects.toThrow("FORUM_INVALID_TARGET");
    }
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "toggle" }))).rejects.toThrow("FORUM_INVALID_BOOKMARK_STATE");
    expect(mocks.bookmarkCreateMany).not.toHaveBeenCalled();
    expect(mocks.shareCreateMany).not.toHaveBeenCalled();
  });

  it("saves only the authenticated member's bookmark and returns observed state and count", async () => {
    mocks.bookmarkFindUnique.mockResolvedValue({ id: "bookmark-1" });
    mocks.bookmarkCount.mockResolvedValue(4);
    await expect(setForumBookmarkAction(form({ postId: "post-1", userId: "other-user", bookmarked: "true" }))).resolves.toEqual({ bookmarked: true, count: 4 });
    expect(mocks.bookmarkCreateMany).toHaveBeenCalledWith({ data: { userId: "user-1", postId: "post-1" }, skipDuplicates: true });
    expect(mocks.bookmarkFindUnique).toHaveBeenCalledWith({ where: { userId_postId: { userId: "user-1", postId: "post-1" } }, select: { id: true } });
    expect(mocks.bookmarkCount).toHaveBeenCalledWith({ where: { postId: "post-1" } });
    for (const path of ["/forum", "/en/forum", "/forum/post-1", "/en/forum/post-1"]) {
      expect(mocks.revalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it("reliably cancels a bookmark for an unavailable topic without touching another account", async () => {
    mocks.postFindUnique.mockResolvedValue({ status: "rejected" });
    mocks.bookmarkCount.mockResolvedValue(2);
    const data = form({ postId: "post-1", userId: "other-user", bookmarked: "false" });
    await expect(setForumBookmarkAction(data)).resolves.toEqual({ bookmarked: false, count: 2 });
    await expect(setForumBookmarkAction(data)).resolves.toEqual({ bookmarked: false, count: 2 });
    expect(mocks.bookmarkDeleteMany).toHaveBeenCalledTimes(2);
    expect(mocks.bookmarkDeleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", postId: "post-1" } });
    expect(mocks.postFindUnique).toHaveBeenCalledWith({
      where: { id: "post-1" }, select: { status: true, isMemberOnly: true },
    });
    expect(mocks.bookmarkCreateMany).not.toHaveBeenCalled();
  });

  it("returns the actual bookmark state if another device changes it during a request", async () => {
    mocks.bookmarkFindUnique.mockResolvedValue({ id: "replacement-bookmark" });
    mocks.bookmarkDeleteMany.mockResolvedValue({ count: 0 });
    mocks.bookmarkCount.mockResolvedValue(3);
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "false" }))).resolves.toEqual({ bookmarked: true, count: 3 });
  });

  it("records shares only for the current account and returns the real deduplicated count", async () => {
    mocks.shareCount.mockResolvedValue(6);
    mocks.shareCreateMany.mockResolvedValue({ count: 0 });
    await expect(recordForumShareAction(form({ postId: "post-1", userId: "other-user" }))).resolves.toEqual({ count: 6 });
    expect(mocks.shareCreateMany).toHaveBeenCalledWith({ data: { userId: "user-1", postId: "post-1" }, skipDuplicates: true });
    expect(mocks.shareCount).toHaveBeenCalledWith({ where: { postId: "post-1" } });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/forum/post-1");
  });

  it("does not announce a successful bookmark or share if its database write fails", async () => {
    mocks.bookmarkCreateMany.mockRejectedValueOnce(new Error("database unavailable"));
    mocks.shareCreateMany.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(setForumBookmarkAction(form({ postId: "post-1", bookmarked: "true" }))).rejects.toThrow("database unavailable");
    await expect(recordForumShareAction(form({ postId: "post-1" }))).rejects.toThrow("database unavailable");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.bookmarkCount).not.toHaveBeenCalled();
    expect(mocks.shareCount).not.toHaveBeenCalled();
  });

});
