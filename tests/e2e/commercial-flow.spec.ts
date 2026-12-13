import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const prisma = new PrismaClient();
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const userEmail = `e2e-paid-${suffix}@enhe.test`;
const password = "E2ePass123!";
const softwareSlug = `e2e-paid-software-${suffix}`;

let userId = "";
let categoryId = "";
let softwareToolId = "";
let downloadFileId = "";
let downloadFilePath = "";

function hasLocalPlaywrightDatabase() {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) return false;
  try {
    const database = new URL(rawUrl);
    const databaseName = decodeURIComponent(database.pathname.replace(/^\/+/, ""));
    return (
      ["postgres:", "postgresql:"].includes(database.protocol) &&
      ["localhost", "127.0.0.1", "::1", "[::1]"].includes(database.hostname) &&
      /(?:^|[_-])(test|e2e)(?:[_-]|$)/i.test(databaseName) &&
      !/(?:^|[_-])(prod|production|live)(?:[_-]|$)/i.test(databaseName)
    );
  } catch {
    return false;
  }
}

const localBaseUrl =
  process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? "3000"}`;
function getLocalPlaywrightBaseOrigin(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}
const localBaseOrigin = getLocalPlaywrightBaseOrigin(localBaseUrl);

function isLocalPlaywrightRequest(requestUrl: string) {
  if (!localBaseOrigin) return false;

  try {
    const url = new URL(requestUrl);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin === localBaseOrigin
    );
  } catch {
    return false;
  }
}

const databaseMutatingE2eEnabled =
  process.env.ENHE_E2E_ALLOW_DATABASE_MUTATION === "1" &&
  hasLocalPlaywrightDatabase() &&
  localBaseOrigin !== null;

test.describe("commercial flow database integration", () => {
test.skip(
  !databaseMutatingE2eEnabled,
  "Requires explicit opt-in and a dedicated local PostgreSQL test/e2e database.",
);

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  if (process.env.ZPAY_MODE?.trim() !== "disabled") {
    throw new Error(
      "This spec requires explicit ZPAY_MODE=disabled to prevent real payment requests.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      email: userEmail,
      passwordHash,
      nickname: "E2E paid software user",
      isTestData: true,
    },
  });
  userId = user.id;

  const category = await prisma.toolCategory.create({
    data: {
      name: `E2E paid software ${suffix}`,
      type: "software",
      status: "active",
      sortOrder: -100,
    },
  });
  categoryId = category.id;

  const uploadDir = join(process.cwd(), "public", "uploads");
  await mkdir(uploadDir, { recursive: true });
  const downloadFileName = `e2e-download-${suffix}.txt`;
  downloadFilePath = join(uploadDir, downloadFileName);
  await writeFile(downloadFilePath, "e2e download");

  const file = await prisma.file.create({
    data: {
      fileName: downloadFileName,
      filePath: downloadFilePath,
      fileUrl: `/uploads/${downloadFileName}`,
      fileSize: BigInt(12),
      mimeType: "text/plain",
    },
  });
  downloadFileId = file.id;

  const software = await prisma.tool.create({
    data: {
      name: `E2E Paid Software ${suffix}`,
      englishName: `E2E Paid Software ${suffix}`,
      slug: softwareSlug,
      type: "software",
      categoryId,
      shortDescription: "E2E paid software purchase check",
      content: "E2E paid software purchase and delivery check",
      isVipRequired: false,
      isDownloadPaid: true,
      downloadPrice: "1.00",
      downloadFileId,
      status: "published",
      sortOrder: -100,
    },
  });
  softwareToolId = software.id;
});

test.afterAll(async () => {
  try {
    const orders = userId
      ? await prisma.order.findMany({
          where: { userId },
          select: { id: true },
        })
      : [];
    const orderIds = orders.map((order) => order.id);

    if (orderIds.length) {
      await prisma.adminAuditLog.deleteMany({
        where: { targetId: { in: orderIds } },
      });
      await prisma.paymentTransaction.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.paymentProof.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.orderRefundRecord.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.toolPurchase.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }

    if (userId) {
      await prisma.analyticsEvent.deleteMany({ where: { userId } });
      await prisma.session.deleteMany({ where: { userId } });
      await prisma.loginAttempt.deleteMany({
        where: { identifier: userEmail },
      });
    }
    if (softwareToolId) {
      await prisma.downloadLog.deleteMany({
        where: { toolId: softwareToolId },
      });
      await prisma.toolUsageLog.deleteMany({
        where: { toolId: softwareToolId },
      });
      await prisma.tool.update({
        where: { id: softwareToolId },
        data: { downloadFileId: null, categoryId: null },
      });
      await prisma.tool.delete({ where: { id: softwareToolId } });
    }
    if (downloadFileId) {
      await prisma.file.deleteMany({ where: { id: downloadFileId } });
    }
    if (categoryId) {
      await prisma.toolCategory.deleteMany({ where: { id: categoryId } });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  } finally {
    await prisma.$disconnect();
    if (downloadFilePath) await rm(downloadFilePath, { force: true });
  }
});

test.beforeEach(async ({ context }) => {
  await context.clearCookies();
  await context.route("**/*", async (route) => {
    if (isLocalPlaywrightRequest(route.request().url())) {
      await route.continue();
      return;
    }
    await route.abort();
  });
});

async function submitLogin(page: Page) {
  const form = page.locator('main form:has(#login-email)');
  await form.locator("#login-email").fill(userEmail);
  await form.locator("#login-password").fill(password);
  await form.locator('button[type="submit"]').click();
}

async function login(page: Page) {
  await page.goto("/login");
  await submitLogin(page);
  await expect(page).toHaveURL(/\/user(?:[/?#]|$)/, { timeout: 15_000 });
}

test("a pending paid software order reaches disabled ZPAY", async ({
  page,
}) => {
  await page.route("**/api/analytics", (route) =>
    route.fulfill({ status: 204 }),
  );
  await login(page);

  const order = await prisma.order.create({
    data: {
      orderNo: `E2E-SOFTWARE-PENDING-${suffix}`,
      userId,
      toolId: softwareToolId,
      orderType: "software_download",
      amount: "1.00",
      paymentMethod: "wechat",
      orderStatus: "pending_payment",
      isTestData: true,
    },
  });
  const payResponse = await page.goto(`/orders/${order.id}/pay`);

  expect(payResponse?.ok()).toBe(true);
  await expect(page).toHaveURL(/\/orders\/[A-Za-z0-9_-]+\/pay$/);
  await expect(page.getByRole("heading", { name: "暂时无法生成支付二维码", exact: true })).toBeVisible();
  await expect(page.getByText("ZPAY_PAYMENT_DISABLED", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /打开.*收银台/ })).toHaveCount(0);
  const current = await prisma.order.findUniqueOrThrow({
    where: { id: order.id }, include: { paymentTransaction: true, toolPurchase: true },
  });
  expect(current).toMatchObject({
    orderType: "software_download", orderStatus: "pending_payment", paymentTransaction: null, toolPurchase: null,
  });
  expect(current.amount.toString()).toBe("1");
});

test("paid software stays locked until a purchase is activated", async ({
  page,
}) => {
  await login(page);

  await page.goto(`/api/tools/${softwareToolId}/download`);
  await expect(page).toHaveURL(
    new RegExp(`/software/${softwareSlug}\\?download=pay-required$`),
  );

  const order = await prisma.order.create({
    data: {
      orderNo: `E2E-SOFTWARE-${suffix}`,
      userId,
      toolId: softwareToolId,
      orderType: "software_download",
      amount: "1.00",
      paymentMethod: "wechat",
      orderStatus: "activated",
      paidAt: new Date(),
      activatedAt: new Date(),
      isTestData: true,
    },
  });
  await prisma.toolPurchase.create({
    data: {
      userId,
      toolId: softwareToolId,
      orderId: order.id,
      amount: "1.00",
    },
  });

  await page.goto(`/api/tools/${softwareToolId}/download`);
  await expect(page).toHaveURL(
    new RegExp(`/uploads/e2e-download-${suffix}\\.txt$`),
  );
});

for (const prefix of ["", "/en"]) {
  test(`${prefix || "zh"} sign-in restores each membership plan and product without creating an order`, async ({ page, context }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/analytics", route => route.fulfill({ status: 204 }));
    async function expectLoginDestination(languagePrefix: string, destination: string) {
      await page.waitForURL(url =>
        url.pathname === `${languagePrefix}/login` && url.searchParams.get("returnTo") === destination,
      { timeout: 30_000 });
      await expect(page.locator('main form input[name="returnTo"]')).toHaveValue(destination);
    }
    const memberTool = await prisma.tool.create({ data: {
      name: "E2E member resource", englishName: "E2E member resource", slug: `e2e-member-${suffix}`,
      type: "software", status: "published", isMemberOnly: true, shortDescription: "Local test",
      content: "Local test resource", deliveryMode: "how_to", installPrompt: "Read", usageSteps: ["Read"],
    } });
    try {
      for (const tier of ["advanced", "super", "ultimate"]) {
        await context.clearCookies();
        const plan = `enhe-member-${tier}-v1`;
        const returnTo = `${prefix}/membership?plan=${plan}&product=${memberTool.id}#${plan}`;
        await page.goto(`${prefix}/membership?product=${memberTool.id}`);
        await page.locator(`article#${plan} a.enhe-membership-plan-action`).click();
        await expectLoginDestination(prefix, returnTo);
        if (tier === "super") {
          for (const lang of prefix ? ["zh", "en"] : ["en", "zh"]) {
            await page.locator(`.redesign-header .redesign-language-link[lang="${lang}"]:visible`).click();
            const languagePrefix = lang === "en" ? "/en" : "";
            await expectLoginDestination(languagePrefix, languagePrefix + returnTo.slice(prefix.length));
          }
        }
        // Let the authenticated header finish its request before deleting the test session.
        const [unreadStatus] = await Promise.all([
          page.waitForResponse(response =>
            new URL(response.url()).pathname === "/api/user/notifications/unread-status",
          { timeout: 30_000 }),
          submitLogin(page),
        ]);
        await expect(page).toHaveURL(returnTo, { timeout: 30_000 });
        expect(unreadStatus.status()).toBe(200);
        const selected = page.locator('article.enhe-membership-plan[aria-current="true"]');
        await expect(selected).toHaveAttribute("id", plan);
        await expect(selected).toBeFocused();
        await expect(selected).toBeInViewport();
        await expect(selected.locator("button.enhe-membership-plan-action")).toBeEnabled();
        await expect(page.locator("dialog[open]")).toHaveCount(0);
        await expect(page.getByRole("link", { name: prefix ? "Back to the product" : "返回原商品" }))
          .toHaveAttribute("href", `${prefix}/software/${memberTool.slug}`);
        await selected.locator("button.enhe-membership-plan-action").click();
        await expect(selected.locator('dialog[open] input[name="planId"]')).toHaveValue(plan);
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog[open]")).toHaveCount(0);
        expect(await prisma.order.count({ where: { userId, orderType: "vip" } })).toBe(0);
      }
    } finally {
      await prisma.tool.delete({ where: { id: memberTool.id } });
    }
  });
}
});
