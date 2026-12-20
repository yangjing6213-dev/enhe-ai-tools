import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminMessagesPage from "./page";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), messages: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: async () => "zh" }));
vi.mock("@/lib/db", () => ({
  prisma: {
    notification: { findMany: mocks.messages },
    paymentProof: { findMany: async () => [] },
    orderRefundRecord: { findMany: async () => [] },
    adminAuditLog: { findMany: async () => [] },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("keeps successful payments visible after the pending queue clears, scoped to this admin", async () => {
  mocks.admin.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.messages.mockResolvedValue([{
    id: "transaction-1", type: "admin_transaction_paid", title: "付款成功，权益已开通",
    content: "#EXAMPLE · 会员 · ¥99.00", linkUrl: "/admin/orders/test-order", readAt: null, createdAt: new Date(),
  }]);
  const html = renderToStaticMarkup(await AdminMessagesPage());
  expect(mocks.messages).toHaveBeenCalledWith(expect.objectContaining({
    where: { userId: "admin-1", type: { startsWith: "admin_transaction_" } },
  }));
  expect(html).toContain("付款成功，权益已开通");
  expect(html).toContain('href="/admin/orders/test-order"');
  expect(html).toContain("未读");
});

it("checks the administrator before reading any private notices", async () => {
  mocks.admin.mockRejectedValue(new Error("denied"));
  await expect(AdminMessagesPage()).rejects.toThrow("denied");
  expect(mocks.messages).not.toHaveBeenCalled();
});
