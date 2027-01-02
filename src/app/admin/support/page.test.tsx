import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminSupportPage from "./page";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), locale: vi.fn(), count: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.locale }));
vi.mock("@/lib/db", () => ({
  prisma: { customerSupportMessage: { count: mocks.count, findMany: mocks.findMany } }
}));

async function render(page?: string | string[]) {
  return renderToStaticMarkup(await AdminSupportPage({ searchParams: Promise.resolve({ page }) }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("React", React);
  mocks.locale.mockResolvedValue("zh");
  mocks.admin.mockResolvedValue({ id: "admin-1" });
  mocks.count.mockResolvedValue(0);
  mocks.findMany.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

it("checks the administrator before reading the inbox", async () => {
  mocks.admin.mockRejectedValue(new Error("denied"));
  await expect(render()).rejects.toThrow("denied");
  expect(mocks.count).not.toHaveBeenCalled();
  expect(mocks.findMany).not.toHaveBeenCalled();
});

it("shows the empty inbox and normalizes invalid page numbers", async () => {
  expect(await render(["2", "3"])).toContain("暂无客服留言");
  expect(mocks.admin).toHaveBeenCalledWith("zh");
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 0, take: 30 }));
});

it("orders newest first, paginates and renders visitor content as text only", async () => {
  mocks.count.mockResolvedValue(61);
  const row = {
    id: "a", message: "<script>test</script>\n你好", email: "visitor@example.com", locale: "zh",
    pagePath: "/software", emailStatus: "accepted", createdAt: new Date("2027-01-01T17:01:02Z")
  };
  mocks.findMany.mockResolvedValue([row, { ...row, id: "b", email: null, emailStatus: "failed" }, { ...row, id: "c", emailStatus: "partial" }]);
  const html = await render("2");
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
    skip: 30, take: 30, orderBy: [{ createdAt: "desc" }, { id: "desc" }]
  }));
  expect(html).toContain("/admin/support?page=1");
  expect(html).toContain("/admin/support?page=3");
  expect(html).toContain("&lt;script&gt;test&lt;/script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("visitor@example.com");
  expect(html).toContain("/software");
  expect(html).toContain("01:01:02");
  expect(html).toContain("邮件服务器已接收");
  expect(html).toContain("邮件发送失败");
  expect(html).toContain("仅接收了部分地址");
  expect(html).toContain("未填写");
});

it("keeps the English inbox usable after the last page", async () => {
  mocks.locale.mockResolvedValue("en");
  mocks.count.mockResolvedValue(31);
  const html = await render("1000");
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 30 }));
  expect(html).toContain("Previous");
  expect(html).not.toContain("/admin/support?page=3");
});
