import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminCommentsPage from "./page";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), find: vi.fn(), count: vi.fn(), locale: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.auth }));
vi.mock("@/lib/db", () => ({ prisma: { comment: { findMany: mocks.find, count: mocks.count } } }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.locale }));
vi.mock("@/lib/user-avatar", () => ({ resolveUserAvatarSrc: async () => null }));
vi.mock("@/components/user-avatar", () => ({ UserAvatar: () => null }));
vi.mock("@/components/emoji-text", () => ({ EmojiText: ({ text }: { text: string }) => text }));
vi.mock("@/components/hold-delete-form", () => ({ HoldDeleteForm: () => null }));
vi.mock("@/app/actions", () => ({
  deleteCommentAction: vi.fn(), saveAdminCommentReplyAction: vi.fn(), updateCommentHomepageDisplayAction: vi.fn(),
  updateCommentPinAction: vi.fn(), updateCommentStatusAction: vi.fn(),
}));

function render(search: Record<string, string> = {}) {
  return AdminCommentsPage({ searchParams: Promise.resolve(search) }).then(renderToStaticMarkup);
}

function row(status: string) {
  return { id: "c-1", status, content: "Example comment", rating: 5,
    user: { id: "u-1", nickname: "Example" }, tool: { name: "Studio" } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  mocks.locale.mockResolvedValue("zh");
  mocks.find.mockResolvedValue([row("pending")]);
  mocks.count.mockResolvedValue(1);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("never asks for pending reviews before the administrator check", async () => {
  mocks.auth.mockRejectedValueOnce(new Error("denied"));
  await expect(render()).rejects.toThrow("denied");
  expect(mocks.find).not.toHaveBeenCalled();
  expect(mocks.count).not.toHaveBeenCalled();
});

it("offers the pending queue and opens a single comment from an inbox link", async () => {
  const html = await render({ commentId: "c-1" });
  expect(html).toContain('href="/admin/comments?status=pending"');
  expect(html).toContain('href="/admin/comments"');
  expect(html).toContain('name="expectedStatus" value="pending"');
  expect(html).toContain("审核通过");
  expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id: "c-1", status: { not: "deleted" } }),
  }));
  expect(mocks.count).toHaveBeenCalledWith({ where: { status: "pending" } });
});

it("replaces the approval control with a confirmed state and retains independent homepage controls", async () => {
  mocks.find.mockResolvedValue([row("approved")]);
  const html = await render();
  expect(html).toContain("已通过");
  expect(html).not.toContain('name="status" value="approved"');
  expect(html).toContain('name="status" value="rejected"');
  expect(html).toContain('name="showOnHomepage"');
  expect(html).toContain("展示到首页");
  mocks.find.mockResolvedValueOnce([{ ...row("approved"), showOnHomepage: true }]);
  expect(await render()).toContain("取消首页展示");
  expect(html).toContain("保存回复");
});

it("shows a confirmation after clearing a filtered page and returns to a valid page", async () => {
  mocks.find.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  const html = await render({ status: "pending", page: "2", review: "approved" });
  expect(html).toContain("评论已通过");
  expect(html).toContain("当前第 1 / 1 页");
  expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({ skip: 0 }));
});

it("does not offer duplicate rejections or a way to revive deleted comments", async () => {
  mocks.locale.mockResolvedValue("en");
  mocks.find.mockResolvedValueOnce([row("rejected")]).mockResolvedValueOnce([row("deleted")]);
  const rejected = await render();
  expect(rejected).toContain("Rejected");
  expect(rejected).not.toContain('name="status" value="rejected"');
  expect(rejected).toContain('name="status" value="approved"');
  expect(await render({ status: "deleted" })).not.toContain('name="expectedStatus"');
});
