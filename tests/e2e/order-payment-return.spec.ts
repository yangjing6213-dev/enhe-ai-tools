import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { createZpayPaymentReturnTicket } from "../../src/lib/zpay-payment-return";

const enabled = Boolean(process.env.DATABASE_URL);
const prisma = new PrismaClient();

test.beforeAll(() => {
  if (!enabled) return;
  const url = new URL(process.env.DATABASE_URL!);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.searchParams.has("host") ||
    !/(?:^|[_-])(test|e2e)(?:[_-]|$)/i.test(name) || /(?:^|[_-])(prod|production|live)(?:[_-]|$)/i.test(name) ||
    process.env.ENHE_E2E_ALLOW_DATABASE_MUTATION !== "1" || process.env.ZPAY_MODE !== "disabled") {
    throw new Error("Wallet return tests require local test data and disabled payments.");
  }
});

test.afterAll(async () => { await prisma.$disconnect(); });

test("the payment return URL stays private with site headers applied", async ({ request }) => {
  const invalid = await request.get("/api/zpay/return/invalid-release-check", { maxRedirects: 0 });
  expect(invalid.status()).toBe(410);
  expect(invalid.headers()["cache-control"]).toContain("no-store");
  expect(invalid.headers()["referrer-policy"]).toBe("no-referrer");
  const session = await request.get("/api/session");
  expect(session.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

for (const channel of ["wxpay", "alipay"] as const) {
  test.describe(channel, () => {
    test.skip(!enabled, "Requires a dedicated local test database.");
    test.use({
      userAgent: "Mozilla/5.0 (iPhone) Mobile " + (channel === "wxpay" ? "MicroMessenger/8.0" : "AlipayClient/10.6"),
      viewport: { width: 390, height: 844 },
    });

    test("wallet return waits for payment, signs in the buyer once and opens their profile", async ({ page, baseURL }) => {
      const origin = new URL(baseURL!).origin;
      const id = randomUUID();
      const buyer = await prisma.user.create({
        data: { nickname: "Local buyer", email: `buyer-${id}@example.test`, passwordHash: "test-only", isTestData: true },
      });
      try {
        await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await prisma.order.create({
          data: {
            id, orderNo: `RETURN-${id}`, orderType: "software_download", amount: 1, userId: buyer.id, isTestData: true,
            paymentMethod: channel === "wxpay" ? "wechat" : "alipay",
            paymentTransaction: { create: { provider: "zpay", paymentType: channel, status: "pending", amount: 1 } },
          },
        });
        const ticket = createZpayPaymentReturnTicket(id);
        await prisma.session.create({ data: {
          id: ticket.id, tokenHash: ticket.tokenHash, userId: buyer.id, expiresAt: new Date(Date.now() + 120_000),
        } });
        const path = `/api/zpay/return/${ticket.token}`;
        const pending = await page.goto(path, { waitUntil: "domcontentloaded" });
        expect(pending?.status()).toBe(202);
        expect(pending?.headers()["referrer-policy"]).toBe("no-referrer");
        await expect(page.getByRole("heading", { name: "正在确认付款" })).toBeVisible();
        expect((await page.context().cookies()).some(cookie => cookie.name === "enhe_session")).toBe(false);

        // Simulate the notification arriving after the mobile browser has returned.
        await prisma.order.update({
          where: { id },
          data: {
            orderStatus: "activated", paidAt: new Date(), activatedAt: new Date(),
            paymentTransaction: { update: { status: "paid", paidAt: new Date() } },
          },
        });
        await page.waitForURL(new URL("/user", origin).href, { timeout: 60000, waitUntil: "domcontentloaded" });
        await expect(page.getByText(`RETURN-${id}`, { exact: true })).toBeVisible();
        const session = await page.request.get("/api/session");
        expect((await session.json()).user?.email).toBe(buyer.email);
        expect((await page.request.get(path, { maxRedirects: 0 })).status()).toBe(410);
        expect(await prisma.session.count({ where: { userId: buyer.id, revokedAt: null } })).toBe(1);
      } finally {
        await prisma.paymentTransaction.deleteMany({ where: { orderId: id } });
        await prisma.order.deleteMany({ where: { id, userId: buyer.id, isTestData: true } });
        await prisma.session.deleteMany({ where: { userId: buyer.id } });
        await prisma.user.delete({ where: { id: buyer.id, isTestData: true } });
      }
    });
  });
}
