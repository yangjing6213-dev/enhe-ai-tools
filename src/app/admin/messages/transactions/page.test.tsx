import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminTransactionsPage from "./page";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), aggregate: vi.fn(), rows: vi.fn(), locale: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.locale }));
vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: (run: (db: unknown) => unknown) => run({ notification: { aggregate: mocks.aggregate, findMany: mocks.rows } }),
  },
}));

const inbox = { userId: "admin-1", type: { startsWith: "admin_transaction_" } };
const newest = new Date("2026-12-20T01:02:03Z");
const row = {
  id: "receipt", type: "admin_transaction_paid", title: "付款成功", content: "DEMO",
  linkUrl: "/admin/orders/demo", readAt: null, createdAt: new Date("2026-12-18T01:00:00Z"),
};
async function render(params: Record<string, string | string[]> = {}) {
  return renderToStaticMarkup(await AdminTransactionsPage({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  mocks.locale.mockResolvedValue("zh");
  mocks.admin.mockResolvedValue({ id: inbox.userId });
  mocks.aggregate.mockResolvedValue({ _count: { _all: 61, readAt: 30 }, _max: { createdAt: newest } });
  mocks.rows.mockResolvedValue([row]);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("requires an administrator before accessing either counts or receipts", async () => {
  mocks.admin.mockRejectedValue(new Error("denied"));
  await expect(render()).rejects.toThrow("denied");
  expect(mocks.aggregate).not.toHaveBeenCalled();
  expect(mocks.rows).not.toHaveBeenCalled();
});

it("scopes the counts and the stable 30-row page to the current administrator", async () => {
  const html = await render({ page: "2", userId: "different", take: "1000" });
  expect(mocks.aggregate).toHaveBeenCalledWith(expect.objectContaining({ where: inbox }));
  expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({
    where: inbox, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: 30, take: 30,
  }));
  expect(html).toContain("共 61 条");
  expect(html).toContain("第 2 / 3 页");
  expect(html).toContain("status=all&amp;page=3");
  expect(html).toContain("status=read&amp;page=1");
  expect(html).toContain('href="/admin/orders/demo"');
  expect(html).toContain("全部标为已读");
  expect(html).toContain('value="' + newest.toISOString() + '"');
});

it("preserves the unread filter when paging and uses only the 31 matching records", async () => {
  const html = await render({ status: "unread", page: "2" });
  expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({
    where: { ...inbox, readAt: null }, skip: 30, take: 30,
  }));
  expect(html).toContain("共 31 条");
  expect(html).toContain("第 2 / 2 页");
  expect(html).toContain("status=unread&amp;page=1");
  expect(html).not.toContain("page=3");
  expect(html).toContain("上一页");
  expect(html).toContain("下一页");
});

it("has exactly one page for 30 read receipts and no read actions on that tab", async () => {
  mocks.locale.mockResolvedValue("en");
  mocks.rows.mockResolvedValue([{ ...row, readAt: newest }]);
  const html = await render({ status: "read" });
  expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({
    where: { ...inbox, readAt: { not: null } }, skip: 0, take: 30,
  }));
  expect(html).toContain("Page 1 of 1");
  expect(html).toContain("Transaction notifications");
  expect(html).not.toContain("Mark all as read");
  expect(html).not.toContain("Mark as read");
  expect(html).not.toContain("page=2");
});

it("shows an empty unread tab without changing the read receipts", async () => {
  mocks.aggregate.mockResolvedValue({ _count: { _all: 30, readAt: 30 }, _max: { createdAt: newest } });
  mocks.rows.mockResolvedValue([]);
  const html = await render({ status: "unread" });
  expect(html).toContain("暂无未读交易通知");
  expect(html).toContain("第 1 / 1 页");
  expect(html).not.toContain("标为已读");
});

it.each(["-1", "1.5", "42oops", "999999999999999999999", ["2", "3"]].map(page => ({ page })))(
  "ignores malformed page %j and invalid filter values", async ({ page }) => {
    await render({ page, status: "archive" });
    expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({ where: inbox, skip: 0, take: 30 }));
  },
);
