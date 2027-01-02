import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { createSessionToken, hashSessionToken, signSessionCookieValue } from "../../src/lib/auth-security";

test("a guest message reaches only the admin inbox even when email is disabled", async ({ page, baseURL }) => {
  test.skip(!process.env.DATABASE_URL, "Requires the isolated PostgreSQL browser fixture.");
  test.setTimeout(150_000);
  const db = new URL(process.env.DATABASE_URL!);
  if (!baseURL || new URL(baseURL).hostname !== "127.0.0.1" || !["127.0.0.1", "localhost"].includes(db.hostname)
    || !/(?:^|[_-])(test|e2e)(?:[_-]|$)/i.test(db.pathname.slice(1)) || /prod|live/i.test(db.pathname)
    || process.env.ENHE_E2E_ALLOW_DATABASE_MUTATION !== "1" || process.env.ADMIN_EMAIL_NOTIFICATIONS_ENABLED !== "false"
    || !process.env.AUTH_SECRET) throw new Error("Requires a local test database, session key and disabled mail.");

  const prisma = new PrismaClient();
  const ref = randomUUID();
  const message = `Support ${ref} <b>plain text</b>`;
  const email = `visitor-${ref}@example.test`;
  const ids: string[] = [];
  try {
    await page.route("**/api/analytics", route => route.fulfill({ status: 204 }));
    await page.addLocatorHandler(page.getByRole("button", { name: "关闭特惠" }), close => close.click());
    await page.goto("/");
    await page.getByRole("button", { name: "客服", exact: true }).click();
    await page.getByRole("button", { name: "没有找到答案，提交留言" }).click();
    await page.getByLabel("问题内容（必填）").fill(message);
    await page.getByLabel("联系邮箱（可选）").fill(email);
    await page.getByRole("button", { name: "发送留言" }).click();
    await expect(page.getByRole("dialog").getByRole("status")).toContainText("留言已发送", { timeout: 30_000 });
    const rows = await prisma.customerSupportMessage.findMany({ where: { message, email } });
    expect(rows).toMatchObject([{ pagePath: "/", emailStatus: "disabled", locale: "zh" }]);

    const guest = await page.request.get("/admin/support", { maxRedirects: 0 });
    expect(guest.status()).toBe(307);
    expect(guest.headers().location).toContain("/login");
    for (const role of ["user", "admin"] as const) {
      const user = await prisma.user.create({
        data: { email: `${role}-${ref}@example.test`, passwordHash: "test-only", role, isTestData: true }
      });
      ids.push(user.id);
      const token = createSessionToken();
      const session = await prisma.session.create({
        data: { userId: user.id, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + 600_000) }
      });
      await page.context().addCookies([{
        name: process.env.AUTH_COOKIE_NAME ?? "enhe_session",
        value: signSessionCookieValue(session.id, token, process.env.AUTH_SECRET),
        url: baseURL
      }]);
      if (role === "user") {
        const denied = await page.request.get("/admin/support");
        const body = await denied.text();
        expect(denied.ok()).toBe(true);
        expect(body).not.toContain(ref);
        expect(body).not.toContain("未启用邮件通知");
        continue;
      }
      const response = await page.goto("/admin/support");
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "客服留言", exact: true })).toBeVisible();
      const row = page.getByRole("article").filter({ hasText: message });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText("未启用邮件通知");
      await expect(row.getByRole("link", { name: email })).toHaveAttribute("href", `mailto:${email}`);
      await expect(row.locator("b")).toHaveCount(0);
    }
  } finally {
    await prisma.customerSupportMessage.deleteMany({ where: { email, message } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids }, isTestData: true } });
    await prisma.$disconnect();
  }
});
