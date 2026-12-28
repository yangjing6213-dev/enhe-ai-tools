import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { hashSessionToken, signSessionCookieValue } from "../../src/lib/auth-security";

const enabled = process.env.ENHE_E2E_ALLOW_DATABASE_MUTATION === "1" && Boolean(process.env.DATABASE_URL);
test.skip(!enabled, "Requires a dedicated local test database and explicit opt-in.");

test("reading admin transactions keeps newer notices, ordinary messages and other admins independent", async ({ page, baseURL }, testInfo) => {
  test.setTimeout(120_000);
  const dbUrl = new URL(process.env.DATABASE_URL!);
  const authSecret = process.env.AUTH_SECRET;
  if (!baseURL || !authSecret || !["localhost", "127.0.0.1", "[::1]"].includes(dbUrl.hostname)
    || !/(?:^|[_-])(test|e2e)(?:[_-]|$)/i.test(decodeURIComponent(dbUrl.pathname.slice(1)))
    || /(?:^|[_-])(prod|production|live)(?:[_-]|$)/i.test(decodeURIComponent(dbUrl.pathname.slice(1)))
    || dbUrl.searchParams.has("host")) throw new Error("Local test configuration required.");

  const db = new PrismaClient();
  const userId = randomUUID();
  const other = randomUUID();
  const created = Date.now();
  const receipt = (n: number) => ({
    id: userId + "-" + n, userId, type: "admin_transaction_paid", title: "订单成交",
    content: "测试订单 DEMO-" + n, linkUrl: "/admin/orders/demo-" + n,
    createdAt: new Date(created - n * 60_000),
  });
  try {
    await db.user.createMany({ data: [userId, other].map(id => ({
      id, nickname: "测试管理员", role: "admin", isTestData: true, passwordHash: "unused-test-only",
    })) });
    await db.notification.createMany({ data: [
      ...[1, 2, 3, 4, 5, 6].map(receipt),
      { ...receipt(7), type: "system", title: "普通站内信", linkUrl: null },
      { ...receipt(8), userId: other },
    ] });
    const token = randomBytes(32).toString("hex");
    const session = await db.session.create({ data: { userId, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + 3_600_000) } });
    await page.context().addCookies([{ name: "enhe_session", value: signSessionCookieValue(session.id, token, authSecret), url: baseURL }]);
    await page.goto("/admin/messages");
    const panel = page.locator('section[aria-labelledby="transaction-notices"]');
    const badge = page.locator('.admin-nav-link[href="/admin/messages"]');
    const count = panel.getByRole("status");
    const all = panel.getByRole("button", { name: "全部标为已读", exact: true });
    const single = panel.getByRole("button", { name: "标为已读", exact: true });
    await expect(count).toHaveText("未读 6");
    await expect(badge).toContainText("有未读交易", { timeout: 15_000 });
    await expect(single).toHaveCount(5);
    const capture = (name: string) => panel.screenshot({
      path: testInfo.outputPath(name + ".png"),
      style: "nextjs-portal { display: none !important; }",
    });
    await expect(single.first()).toHaveAccessibleDescription(/DEMO-1/);
    await capture("unread");
    await single.first().click();
    await expect(count).toHaveText("未读 5", { timeout: 15_000 });
    const original = await db.notification.findUniqueOrThrow({ where: { id: receipt(1).id } });
    expect(original.readAt).not.toBeNull();
    await page.reload();
    await expect(panel.locator('a[href="/admin/orders/demo-1"]')).toContainText("已读");
    await expect(badge).toContainText("有未读交易");
    await db.notification.create({ data: {
      ...receipt(0), createdAt: new Date(), title: "退款完成", type: "admin_transaction_refund_completed", linkUrl: "/admin/refunds/demo-0",
    } });
    await all.click();
    await expect(count).toHaveText("未读 1");
    await expect(panel.locator('a[href="/admin/refunds/demo-0"]')).toContainText("未读");
    await expect(single).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await capture("mobile");
    expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await all.click();
    await expect(count).toHaveText("未读 0");
    await expect(all).toHaveCount(0);
    await expect(single).toHaveCount(0);
    await expect(badge).not.toContainText("有未读交易", { timeout: 8_000 });
    await expect(panel.locator('a[href="/admin/refunds/demo-0"]')).toContainText("已读");
    await capture("all-read");
    const outstanding = await db.notification.findMany({ where: { userId: { in: [userId, other] }, readAt: null }, orderBy: { id: "asc" } });
    expect(outstanding.map(row => row.id)).toEqual([receipt(7).id, receipt(8).id]);
    expect((await db.notification.findUniqueOrThrow({ where: { id: original.id } })).readAt).toEqual(original.readAt);
    await panel.getByRole("link", { name: "查看站内信" }).click();
    await expect(page.locator("#notifications .user-center-notification--read").first()).toContainText("DEMO-0", { timeout: 20_000 });
    await expect(page.locator("#notifications .user-center-notification--unread")).toHaveText(/普通站内信/);
    await page.context().addCookies([{ name: "enhe_locale", value: "en", url: baseURL }]);
    await page.goto("/admin/messages");
    await expect(count).toHaveText("Unread 0");
    await expect(panel.getByRole("link", { name: "Open inbox" })).toHaveAttribute("href", "/en/user#notifications");
    await expect(panel.locator('a[href="/admin/refunds/demo-0"]')).toContainText("Refund completed");
  } finally {
    await db.user.deleteMany({ where: { id: { in: [userId, other] }, isTestData: true } });
    await db.$disconnect();
  }
});
