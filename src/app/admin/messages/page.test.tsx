import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminMessagesPage from "./page";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), messages: vi.fn(), unread: vi.fn(), pendingComments: vi.fn(), locale: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.locale }));
vi.mock("@/lib/db", () => ({
  prisma: {
    notification: { findMany: mocks.messages, count: mocks.unread },
    comment: { count: mocks.pendingComments },
    paymentProof: { findMany: async () => [] },
    orderRefundRecord: { findMany: async () => [] },
    adminAuditLog: { findMany: async () => [] },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  mocks.locale.mockResolvedValue("zh");
  mocks.unread.mockResolvedValue(1);
  mocks.pendingComments.mockResolvedValue(31);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("keeps successful payments visible after the pending queue clears, scoped to this admin", async () => {
  mocks.admin.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.messages.mockResolvedValue([{
    id: "transaction-1", type: "admin_transaction_paid", title: "付款成功，权益已开通",
    content: "#EXAMPLE · 会员 · ¥99.00", linkUrl: "/admin/orders/test-order", readAt: null, createdAt: new Date(),
  }]);
  const html = renderToStaticMarkup(await AdminMessagesPage());
  expect(mocks.pendingComments).toHaveBeenCalledWith({ where: { status: "pending" } });
  expect(html).toContain('href="/admin/comments?status=pending"');
  expect(html).toContain("待审核评论");
  expect(html).toContain(">31<");
  expect(html).not.toContain("暂无待处理的付款、退款或上传异常");
  expect(mocks.messages).toHaveBeenCalledWith(expect.objectContaining({
    where: { userId: "admin-1", type: { startsWith: "admin_transaction_" } },
    take: 5,
  }));
  expect(html).toContain('href="/admin/messages/transactions#transaction-list"');
  expect(html).toContain("查看全部");
  expect(html).toContain("付款成功，权益已开通");
  expect(html).toContain('href="/admin/orders/test-order"');
  expect(html).toContain("未读");
  expect(html).toContain("标为已读");
  expect(html).toContain('value="transaction-1"');
  expect(html).toContain("全部标为已读");
  expect(mocks.unread).toHaveBeenCalledWith({
    where: { userId: "admin-1", type: { startsWith: "admin_transaction_" }, readAt: null },
  });
});

it("offers bulk read for older unread transactions even if all five latest are read", async () => {
  mocks.admin.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.locale.mockResolvedValue("en");
  const newest = new Date("2026-12-18T11:00:00Z");
  mocks.messages.mockResolvedValue(Array.from({ length: 5 }, (_, index) => ({
    id: `read-${index}`, type: "admin_transaction_paid", title: "Paid", content: "#LOCAL",
    linkUrl: "/admin/orders/local", readAt: newest, createdAt: new Date(newest.getTime() - index * 1000),
  })));
  const html = renderToStaticMarkup(await AdminMessagesPage());
  expect(html).toContain("Mark all as read");
  expect(html).toContain("View all");
  expect(html).toContain(newest.toISOString());
  expect(html).toContain(">Read</span>");
  expect(html).toContain("includes older transaction notices");
  expect(html).not.toContain("Mark as read");
  expect(html).toContain('href="/en/user#notifications"');
});

it("does not offer a read operation when the inbox is empty", async () => {
  mocks.admin.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.messages.mockResolvedValue([]);
  mocks.unread.mockResolvedValue(0);
  mocks.pendingComments.mockResolvedValue(0);
  const html = renderToStaticMarkup(await AdminMessagesPage());
  expect(html).toContain("暂无交易通知");
  expect(html).toContain("暂无待处理的付款、退款或上传异常");
  expect(html).toContain("查看全部");
  expect(html).not.toContain("标为已读");
});

it("checks the administrator before reading any private notices", async () => {
  mocks.admin.mockRejectedValue(new Error("denied"));
  await expect(AdminMessagesPage()).rejects.toThrow("denied");
  expect(mocks.messages).not.toHaveBeenCalled();
  expect(mocks.unread).not.toHaveBeenCalled();
  expect(mocks.pendingComments).not.toHaveBeenCalled();
});
