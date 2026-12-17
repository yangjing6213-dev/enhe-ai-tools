import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

async function checkKeyboardClearance(page: Page) {
  const requirements = page.locator('a[href="#tool-requirements"]');
  const purchase = page.locator('a[href="#tool-purchase"]').first();
  const bar = page.locator(".tool-detail-mobile-purchase-bar");
  await expect.poll(() => bar.evaluate(element => {
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom);
    return padding - element.getBoundingClientRect().height;
  })).toBeGreaterThanOrEqual(8);
  for (const [start, target, key] of [
    [purchase, requirements, "Tab"],
    [requirements, purchase, "Shift+Tab"],
  ] as const) {
    await start.evaluate(element => element.focus({ preventScroll: true }));
    // Place the next target behind the dock but inside the viewport before tabbing.
    await target.evaluate(element => window.scrollBy({
      top: element.getBoundingClientRect().bottom - innerHeight + 4,
      behavior: "instant",
    }));
    const dock = await bar.boundingBox();
    const box = await target.boundingBox();
    expect(box!.y + box!.height / 2).toBeGreaterThan(dock!.y);
    await page.keyboard.press(key);
    await expect(target).toBeFocused();
    await expect.poll(() => target.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const dock = document.querySelector(".tool-detail-mobile-purchase-bar")!.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return rect.bottom < dock.top && element.contains(hit);
    })).toBe(true);
  }
}

function localDatabaseEnabled() {
  if (process.env.ENHE_E2E_ALLOW_DATABASE_MUTATION !== "1") return false;
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    const name = decodeURIComponent(url.pathname.slice(1));
    return ["postgres:", "postgresql:"].includes(url.protocol)
      && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      && /(?:^|[_-])(test|e2e)(?:[_-]|$)/i.test(name)
      && !/(?:^|[_-])(prod|production|live)(?:[_-]|$)/i.test(name);
  } catch {
    return false;
  }
}

test.describe("product trust and creator contact", () => {
  test.skip(!localDatabaseEnabled(), "Requires explicit opt-in and a dedicated local test database.");
  test.setTimeout(180_000);
  const prisma = new PrismaClient();
  const suffix = `${Date.now()}-${process.pid}`;
  const password = "LocalCreatorE2E123!";
  const adminEmail = `creator-${suffix}@enhe.test`;
  const viewerEmail = `viewer-${suffix}@enhe.test`;
  const slug = `creator-check-${suffix}`;
  let adminId = "";
  let viewerId = "";
  let toolId = "";

  test.beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await prisma.user.create({ data: { email: adminEmail, passwordHash, nickname: "Local creator", role: "admin", isTestData: true } });
    adminId = admin.id;
    // This isolated fixture represents an independent reviewer counted by the public page.
    const viewer = await prisma.user.create({ data: { email: viewerEmail, passwordHash, nickname: "Local reader", isTestData: false } });
    viewerId = viewer.id;
    const tool = await prisma.tool.create({ data: {
      name: "Local creator product", englishName: "Local creator product", slug,
      type: "software", status: "published", creatorId: adminId,
      shortDescription: "A local product for testing creator information and manual safety reviews.",
      content: "This local test product helps verify that creator profiles, safety review details, and contact messages work correctly together.",
      systemRequirement: "Windows 11", version: "1.0",
    } });
    toolId = tool.id;
    await prisma.comment.createMany({ data: [
      { userId: viewerId, toolId, content: "Approved review", rating: 4, status: "approved" },
      { userId: viewerId, toolId, content: "Pending review", rating: 1, status: "pending" },
    ] });
  });

  test.beforeEach(async ({ context, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  });

  test.afterAll(async () => {
    try {
      if (toolId) {
        await prisma.adminAuditLog.deleteMany({ where: { targetId: toolId } });
        await prisma.comment.deleteMany({ where: { toolId } });
        await prisma.toolPriceSpec.deleteMany({ where: { toolId } });
        await prisma.tool.deleteMany({ where: { id: toolId } });
      }
      const ids = [adminId, viewerId].filter(Boolean);
      if (ids.length) {
        await prisma.analyticsEvent.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
        await prisma.loginAttempt.deleteMany({ where: { identifier: { in: [adminEmail, viewerEmail] } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  async function login(page: Page, email: string) {
    await page.goto("/login");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page).toHaveURL(email === adminEmail ? /\/admin$/ : /\/user(?:[/?#]|$)/, { timeout: 30_000 });
  }

  test("admin review and bio appear publicly, and creator receives a reader's message", async ({ page, context }, testInfo) => {
    await login(page, adminEmail);
    await page.goto("/admin/software/new");
    await expect(page.locator('select[name="creatorId"]')).toHaveValue(adminId);
    await expect(page.locator('input[name="securityReviewed"]')).not.toBeChecked();
    await page.goto(`/admin/software/${toolId}`);
    await page.locator('input[name="securityReviewed"]').check();
    await page.locator('textarea[name="creatorBio"]').fill("I build useful AI tools.");
    await page.locator('.enhe-admin-tool-editor-form button[type="submit"]').click();
    await expect(page).toHaveURL(/saved=1/, { timeout: 30_000 });
    expect((await prisma.tool.findUniqueOrThrow({ where: { id: toolId } })).securityReviewedAt).not.toBeNull();

    for (const prefix of ["", "/en"]) {
      await page.goto(`${prefix}/software`);
      const card = page.locator(".redesign-software-card").filter({ has: page.getByRole("heading", { name: "Local creator product", exact: true }) }).first();
      await expect(card.locator(".redesign-software-card-trust")).toBeVisible();
      await page.goto(`${prefix}/software/${slug}`);
      await expect(page.locator(".product-safety-info-card")).toBeVisible();
      await expect(page.locator(".creator-profile-bio")).toHaveText("I build useful AI tools.");
      await expect(page.locator(".creator-profile-products")).toContainText("1");
      await expect(page.locator(".creator-profile-rating")).toContainText("4.0");
      await expect(page.locator(".creator-profile-rating-count")).toHaveText(prefix ? "1 product ratings" : "1 条作品评分");
    }

    await page.setViewportSize({ width: 1440, height: 1000 });
    const facts = await page.locator(".tool-detail-facts-grid").boundingBox();
    const creator = await page.locator(".creator-profile-card").boundingBox();
    expect(creator!.x).toBeGreaterThanOrEqual(facts!.x + facts!.width);
    expect(creator!.width).toBeGreaterThan(facts!.width);
    expect(Math.abs(creator!.y - facts!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(creator!.height - facts!.height)).toBeLessThanOrEqual(1);
    const workNameFont = await page.locator(".creator-profile-work-list a").first().evaluate(element => getComputedStyle(element).fontSize);
    const workCountFont = await page.locator(".creator-profile-products").evaluate(element => getComputedStyle(element).fontSize);
    expect(workNameFont).toBe(workCountFont);
    await expect(page.locator(".product-safety-info-card + .product-refund-policy-card")).toBeVisible();
    await page.locator(".tool-detail-product-layout").screenshot({ path: testInfo.outputPath("creator-desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator(".creator-profile-card").screenshot({ path: testInfo.outputPath("creator-mobile.png") });

    const layouts = ["", "/en"].flatMap(prefix => [1440, 390].map(width => ({ prefix, width })));
    const stableCards = page.locator(".product-supported-agents-card, .product-safety-info-card");
    const cardSizes = () => stableCards.evaluateAll(cards => cards.map(card => {
      const { width, height } = card.getBoundingClientRect();
      return { width, height };
    }));
    const freeSizes = new Map<string, Awaited<ReturnType<typeof cardSizes>>>();
    await prisma.tool.update({ where: { id: toolId }, data: { supportedAgents: ["Codex", "Cursor"] } });
    for (const { prefix, width } of layouts) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${prefix}/software/${slug}`);
      await expect(stableCards).toHaveCount(2);
      await expect(page.locator(".product-safety-info-card + .product-refund-policy-card")).toContainText(prefix ? "no separate charge" : "不单独收费");
      await expect(page.locator("#tool-requirements")).not.toContainText(prefix ? "Product version" : "商品版本");
      await expect(page.locator(".product-refund-policy-slot")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      freeSizes.set(`${prefix}:${width}`, await cardSizes());
    }

    await prisma.tool.update({ where: { id: toolId }, data: { isDownloadPaid: true, downloadPrice: 5 } });
    for (const { prefix, width } of layouts) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${prefix}/software/${slug}`);
      await expect(page.locator(".product-refund-policy-card")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      if (width === 390) expect(await cardSizes()).toEqual(freeSizes.get(`${prefix}:${width}`));
      const factCards = page.locator(".tool-detail-facts-grid > *");
      expect(await factCards.evaluateAll(cards => cards.every(card => (
        card.scrollWidth <= card.clientWidth + 1 && card.scrollHeight <= card.clientHeight + 1
      )))).toBe(true);
      const payment = await page.locator("#tool-purchase-payment-method").boundingBox();
      const purchase = await page.locator(".tool-detail-purchase-submit").boundingBox();
      expect(Math.abs(payment!.x - purchase!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(payment!.width - purchase!.width)).toBeLessThanOrEqual(1);
      expect(purchase!.y).toBeGreaterThan(payment!.y + payment!.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const purchaseBar = page.locator(".tool-detail-mobile-purchase-bar");
      if (width === 390) {
        await expect(purchaseBar).toBeVisible();
        await expect(purchaseBar).toHaveCSS("position", "fixed");
        await expect(purchaseBar).toContainText("¥5.00");
        const barBottom = () => purchaseBar.evaluate(element => element.getBoundingClientRect().bottom);
        expect(await barBottom()).toBeCloseTo(1000, 0);
        // Position the imageless fixture deterministically and simulate a 34px safe area at 320px.
        const spacer = await page.addStyleTag({ content: `
          html { scroll-behavior: auto; }
          .tool-detail-summary { margin-top: 100vh; }
          @media (width: 320px) { .tool-detail-mobile-purchase-bar { padding-bottom: 43px; } }
        ` });
        for (const mobileWidth of [320, 390, 767]) {
          await page.setViewportSize({ width: mobileWidth, height: 844 });
          await checkKeyboardClearance(page);
        }
        await spacer.evaluate(element => element.parentNode!.removeChild(element));
        await page.setViewportSize({ width, height: 1000 });
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        expect(await barBottom()).toBeCloseTo(1000, 0);
        await purchaseBar.getByRole("link").click();
        await expect(page).toHaveURL(/#tool-purchase$/);
        await expect(page.locator("#tool-purchase")).toBeInViewport();
      }
      if (width === 1440) {
        await expect(purchaseBar).toBeHidden();
        const paidFacts = await page.locator(".tool-detail-facts-grid").boundingBox();
        const paidCreator = await page.locator(".creator-profile-card").boundingBox();
        expect(Math.abs(paidFacts!.y - paidCreator!.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(paidFacts!.height - paidCreator!.height)).toBeLessThanOrEqual(1);
        await page.locator(".tool-detail-product-layout").screenshot({ path: testInfo.outputPath(`paid-creator-${prefix ? "en" : "zh"}.png`) });
      }
      await page.locator("#tool-purchase").screenshot({ path: testInfo.outputPath(`purchase-${prefix ? "en" : "zh"}-${width}.png`) });
    }

    await context.clearCookies();
    await login(page, viewerEmail);
    await page.goto(`/software/${slug}`);
    await page.getByRole("button", { name: "联系创作者", exact: true }).click();
    const message = "请问这个产品是否支持离线使用？";
    await page.locator('.creator-contact-form textarea').fill(message);
    await page.getByRole("button", { name: "发送留言", exact: true }).click();
    await expect(page.locator(".creator-contact-success")).toBeVisible();
    expect(await prisma.notification.count({ where: { userId: adminId, senderId: viewerId, type: "creator_message" } })).toBe(1);
    await context.clearCookies();
    await login(page, adminEmail);
    await page.goto("/user");
    const receivedMessage = page.locator(".user-center-notification").filter({ hasText: message }).first();
    await expect(receivedMessage).toBeVisible();
    await receivedMessage.getByText("回复此消息", { exact: true }).click();
    const reply = "支持离线使用，下载后可在本地运行。";
    await receivedMessage.locator('textarea[name="content"]').fill(reply);
    await receivedMessage.getByRole("button", { name: "发送回复", exact: true }).click();
    await expect(receivedMessage.getByRole("status")).toContainText("回复已发送，原留言已标记为已读。");
    const originalMessage = await prisma.notification.findFirstOrThrow({ where: { userId: adminId, senderId: viewerId, type: "creator_message", content: { contains: message } } });
    expect(originalMessage.readAt).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId: viewerId, senderId: adminId, type: "creator_message_reply", content: { contains: reply } } })).toBe(1);
    await page.screenshot({ path: testInfo.outputPath("creator-inbox-reply-read.png"), fullPage: true });

    await page.goto(`/admin/software/${toolId}`);
    await page.locator('input[name="securityReviewed"]').uncheck();
    await page.locator('.enhe-admin-tool-editor-form button[type="submit"]').click();
    await expect(page).toHaveURL(/saved=1/, { timeout: 30_000 });
    await page.goto(`/software/${slug}`);
    await expect(page.locator(".product-safety-info-card")).toHaveCount(0);
  });
});
