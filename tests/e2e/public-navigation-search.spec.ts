import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const password = "NavAudit123!";
const userEmail = `nav-user-${suffix}@enhe.test`;
const adminEmail = `nav-admin-${suffix}@enhe.test`;

const toolToken = `tool${suffix}`;
const draftToken = `draft${suffix}`;
const tutorialToken = `tutorial${suffix}`;
const inactiveTutorialToken = `inactive${suffix}`;
const newsToken = `news${suffix}`;
const draftNewsToken = `draftnews${suffix}`;
const trendToken = `trend${suffix}`;
const missingToken = `missing${suffix}`;

let userId = "";
let adminId = "";
let softwareCategoryId = "";
let tutorialCategoryId = "";
let publishedToolId = "";
let draftToolId = "";
let tutorialToolId = "";
let inactiveTutorialToolId = "";
let publishedNewsId = "";
let draftNewsId = "";
let trendId = "";

test.describe.configure({ mode: "serial" });

function bilingual(zh: string, en: string) {
  return `[[zh]]${zh}[[/zh]][[en]]${en}[[/en]]`;
}

test.beforeAll(async () => {
  const passwordHash = await bcrypt.hash(password, 12);
  const [user, admin, softwareCategory, tutorialCategory] = await Promise.all([
    prisma.user.create({
      data: { email: userEmail, passwordHash, nickname: "导航普通用户" },
    }),
    prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        nickname: "导航管理员",
        role: "admin",
      },
    }),
    prisma.toolCategory.create({
      data: {
        name: `审计视频分类 ${suffix}`,
        type: "software",
        status: "active",
        sortOrder: -200,
      },
    }),
    prisma.toolCategory.create({
      data: {
        name: `审计教程分类 ${suffix}`,
        type: "skill_learning",
        status: "active",
        sortOrder: -200,
      },
    }),
  ]);
  userId = user.id;
  adminId = admin.id;
  softwareCategoryId = softwareCategory.id;
  tutorialCategoryId = tutorialCategory.id;

  const [publishedTool, draftTool, tutorialTool, inactiveTutorialTool] =
    await Promise.all([
      prisma.tool.create({
        data: {
          name: `公开AI工具 ${toolToken}`,
          englishName: `Published AI Tool ${toolToken}`,
          slug: `audit-tool-${suffix}`,
          type: "software",
          categoryId: softwareCategory.id,
          shortDescription: bilingual(
            `用于验证公开工具搜索 ${toolToken}`,
            `Published AI tool ${toolToken} for testing safe public search results and locale-aware summaries.`,
          ),
          content: bilingual(
            `公开工具详情内容 ${toolToken}`,
            `This published AI tool ${toolToken} provides enough genuine English source content for indexing, search, product details, and locale verification.`,
          ),
          status: "published",
          sortOrder: -200,
        },
      }),
      prisma.tool.create({
        data: {
          name: `草稿AI工具 ${draftToken}`,
          englishName: `Draft AI Tool ${draftToken}`,
          slug: `audit-draft-tool-${suffix}`,
          type: "software",
          categoryId: softwareCategory.id,
          shortDescription: `草稿不应公开 ${draftToken}`,
          content: `草稿详情不应公开 ${draftToken}`,
          status: "draft",
          sortOrder: -199,
        },
      }),
      prisma.tool.create({
        data: {
          name: `公开AI教程 ${tutorialToken}`,
          englishName: `Published AI Tutorial ${tutorialToken}`,
          slug: `audit-tutorial-${suffix}`,
          type: "skill_learning",
          categoryId: tutorialCategory.id,
          shortDescription: bilingual(
            `用于验证教程搜索 ${tutorialToken}`,
            `Published AI tutorial ${tutorialToken} with practical steps, prerequisites, outcomes, and public learning guidance.`,
          ),
          content: bilingual(
            `教程详情与实战说明 ${tutorialToken}`,
            `This published AI tutorial ${tutorialToken} shows how to prepare a short summary of a public document. Start by choosing a source and writing down the facts to retain. Open the editor, paste a short excerpt, and ask for three bullet points. Compare every point against the original text, correct any missing details, then save the draft. If a claim cannot be verified, remove it before sharing the result.`,
          ),
          status: "published",
          sortOrder: -200,
        },
      }),
      prisma.tool.create({
        data: {
          name: `无有效教程课程 ${inactiveTutorialToken}`,
          englishName: `Inactive Tutorial ${inactiveTutorialToken}`,
          slug: `audit-inactive-tutorial-${suffix}`,
          type: "skill_learning",
          categoryId: tutorialCategory.id,
          shortDescription: `不应出现在教程中心 ${inactiveTutorialToken}`,
          content: `停用教程内容 ${inactiveTutorialToken}`,
          status: "published",
          sortOrder: -199,
        },
      }),
    ]);
  publishedToolId = publishedTool.id;
  draftToolId = draftTool.id;
  tutorialToolId = tutorialTool.id;
  inactiveTutorialToolId = inactiveTutorialTool.id;

  await Promise.all([
    prisma.tutorial.create({
      data: {
        toolId: tutorialTool.id,
        title: bilingual(
          `公开教程步骤 ${tutorialToken}`,
          `Published tutorial steps ${tutorialToken}`,
        ),
        content: bilingual(
          `完成公开教程操作 ${tutorialToken}`,
          `Follow the published tutorial steps ${tutorialToken} to complete the practical workflow safely.`,
        ),
        status: "active",
        sortOrder: -200,
      },
    }),
    prisma.tutorial.create({
      data: {
        toolId: inactiveTutorialTool.id,
        title: `停用教程 ${inactiveTutorialToken}`,
        content: `停用教程不应公开 ${inactiveTutorialToken}`,
        status: "disabled",
        sortOrder: -199,
      },
    }),
  ]);

  const englishNewsContent = Array.from(
    { length: 16 },
    (_, index) => `Step ${index + 1} explains how a team reviews the workflow and verifies the published changes.`,
  ).join(" ");
  const [publishedNews, draftNews] = await Promise.all([
    prisma.newsArticle.create({
      data: {
        title: `公开AI资讯 ${newsToken}`,
        englishTitle: `Published AI News ${newsToken}`,
        slug: `audit-news-${suffix}`,
        summary: `公开资讯摘要 ${newsToken}`,
        content: `公开资讯正文 ${newsToken}`,
        englishSummary: `Published AI news ${newsToken} with verified public information and a clear reader summary.`,
        englishContent: `Published AI news ${newsToken}. ${englishNewsContent}`,
        status: "published",
        publishedAt: new Date(),
      },
    }),
    prisma.newsArticle.create({
      data: {
        title: `草稿AI资讯 ${draftNewsToken}`,
        slug: `audit-draft-news-${suffix}`,
        summary: `草稿摘要 ${draftNewsToken}`,
        content: `草稿正文 ${draftNewsToken}`,
        status: "draft",
      },
    }),
  ]);
  publishedNewsId = publishedNews.id;
  draftNewsId = draftNews.id;

  const trend = await prisma.aiTrendBriefing.create({
    data: {
      date: new Date(Date.now() - Math.floor(Math.random() * 60_000)),
      slug: `2026-07-${String(Math.floor(Math.random() * 20) + 1).padStart(2, "0")}`,
      title: `Published AI Trend ${trendToken}`,
      summary: `Published market and demand trend analysis ${trendToken}.`,
      coreConclusion: `Verified public trend conclusion ${trendToken}.`,
      publicHighlights: [`Public trend signal ${trendToken}`],
      fullHtml: `<p>Published trend briefing ${trendToken}</p>`,
      status: "published",
      publishedAt: new Date(),
    },
  });
  trendId = trend.id;
});

test.afterAll(async () => {
  const toolIds = [
    publishedToolId,
    draftToolId,
    tutorialToolId,
    inactiveTutorialToolId,
  ].filter(Boolean);
  const userIds = [userId, adminId].filter(Boolean);

  await prisma.tutorial.deleteMany({ where: { toolId: { in: toolIds } } });
  await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.loginAttempt.deleteMany({
    where: { identifier: { in: [userEmail, adminEmail] } },
  });
  await prisma.tool.deleteMany({ where: { id: { in: toolIds } } });
  await prisma.toolCategory.deleteMany({
    where: { id: { in: [softwareCategoryId, tutorialCategoryId].filter(Boolean) } },
  });
  await prisma.newsArticle.deleteMany({
    where: { id: { in: [publishedNewsId, draftNewsId].filter(Boolean) } },
  });
  await prisma.aiTrendBriefing.deleteMany({
    where: { id: trendId || "__none__" },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

test.beforeEach(async ({ context }) => {
  await context.clearCookies();
});

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /登录|Log in/i }).click();
}

test("VIP topic links can be added, edited and switched back to public", async ({ page }) => {
  const title = `VIP links ${suffix}`;
  const address = "https://example.invalid/access?token=private";
  const surface = page.locator(".rich-text-editor__surface");
  const dialog = page.getByRole("dialog", { name: "超链接" });
  const checkbox = dialog.getByRole("checkbox", { name: "VIP 下载链接" });
  const apply = dialog.getByRole("button", { name: "确定" });
  const topicVip = page.locator('input[type="checkbox"][name="isMemberOnly"]');
  const lookup = () => prisma.forumPost.findFirstOrThrow({ where: { title, authorId: adminId } });
  try {
    await login(page, adminEmail);
    await expect(page).toHaveURL(/\/admin/, { timeout: 15_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/forum/new");
    await page.locator('input[name="title"]').fill(title);
    await surface.fill("领取资源");
    await surface.selectText();
    await page.getByRole("button", { name: "超链接", exact: true }).click();
    await expect(checkbox).not.toBeChecked();
    await dialog.getByLabel("链接地址").fill(address);
    await checkbox.check();
    await apply.click();
    await expect(topicVip).toBeChecked();
    await expect(surface.locator('a[data-forum-link="vip"]')).toHaveText("领取资源");
    await page.getByRole("button", { name: "发布话题", exact: true }).click();
    await expect(page).toHaveURL(/submitted=1/);
    const saved = await lookup();
    expect(saved).toMatchObject({ isMemberOnly: true, content: `[领取资源](vip:${address})` });
    await page.goto(`/admin/forum/${saved.id}/edit`);
    await surface.locator("a").click();
    await expect(checkbox).toBeChecked();
    await expect(dialog.getByLabel("链接地址")).toHaveValue(address);
    await checkbox.uncheck();
    await dialog.getByLabel("链接地址").fill("https://example.invalid/download");
    await apply.click();
    await expect(topicVip).toBeChecked();
    await page.getByRole("button", { name: "保存修改", exact: true }).click();
    await expect(page).toHaveURL(/saved=1/);
    expect(await lookup()).toMatchObject({ isMemberOnly: true, content: "[领取资源](public:https://example.invalid/download)" });
    await page.reload();
    await surface.locator("a").click();
    await expect(checkbox).not.toBeChecked();
  } finally {
    await prisma.forumPost.deleteMany({ where: { title, authorId: adminId } });
  }
});

test("VIP topic previews are public but only active members receive download links", async ({ page }) => {
  const target = `https://example.invalid/private-${suffix}.zip`;
  const topic = await prisma.forumPost.create({
    data: {
      title: `VIP 阅读测试 ${suffix}`, content: `公开说明 [下载文件](vip:${target})\n\n${target}\n\n[官网](public:https://example.invalid/docs) [旧链接](/ai-models)`,
      authorId: adminId, category: "workflow", status: "approved", isMemberOnly: true,
    },
  });
  let membershipId: string | undefined;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const path = `/forum/${topic.id}`;
    await page.goto("/forum");
    await expect(page.locator(`h2 a[href="${path}"]`)).toHaveText(topic.title);
    // A direct visit may expose the download link before React has loaded.
    let release!: () => void;
    const scripts = new Promise<void>(resolve => { release = resolve; });
    const chunks = "**/_next/static/**/*.js*";
    await page.route(chunks, async route => { await scripts; await route.continue(); });
    const notice = page.locator("#forum-vip-download");
    try {
      await page.goto("/en" + path, { waitUntil: "commit" });
      await page.locator(".forum-detail-content a").filter({ hasText: "下载文件" }).getByRole("img", { name: "Members-only download" }).click();
      await expect(notice).toBeVisible({ timeout: 3000 });
      expect(new URL(page.url()).pathname).toBe("/en" + path);
    } finally {
      release();
    }
    await page.waitForLoadState("load");
    await page.unroute(chunks);
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Close" }).click();
    await expect(notice).toBeHidden();
    for (const prefix of ["/en", ""]) {
      if (!prefix) {
        await login(page, userEmail);
        await expect(page).toHaveURL(/\/user/, { timeout: 15_000 });
      }
      const response = await page.goto(prefix + path);
      expect(response?.status()).toBe(200);
      expect(await response!.text()).not.toContain("private-" + suffix);
      const content = page.locator(".forum-detail-content");
      await expect(content).toContainText("公开说明");
      await expect(content.getByRole("link", { name: "官网" })).toHaveAttribute("href", "https://example.invalid/docs");
      await expect(content.getByRole("link", { name: "旧链接" })).toHaveAttribute("href", "/ai-models");
      await expect(content.locator("[data-forum-vip-download]")).toHaveCount(2);
      await expect(content.locator("[data-forum-vip-download] img.forum-vip-link-badge")).toHaveCount(2);
      await expect(content.locator("a:not([data-forum-vip-download]) img.forum-vip-link-badge")).toHaveCount(0);
      await content.getByText("下载文件").click();
      const dialog = page.locator("#forum-vip-download");
      await expect(dialog).toBeVisible();
      await expect(dialog.locator(`a[href="${prefix}/membership"]`)).toBeVisible();
      await dialog.getByRole("button", { name: prefix ? "Close" : "关闭" }).click();
      await expect(dialog).toBeHidden();
      expect(new URL(page.url()).pathname).toBe(prefix + path);
    }
    const membership = await prisma.membership.create({
      data: { userId, vipType: "高级会员", startTime: new Date(Date.now() - 60000), endTime: new Date(Date.now() + 3600000) },
    });
    membershipId = membership.id;
    await page.reload();
    await expect(page.locator(".forum-detail-content").getByRole("link", { name: "下载文件" })).toHaveAttribute("href", target);
    await expect(page.locator(".forum-detail-content a img.forum-vip-link-badge")).toHaveCount(1);
    await expect(page.locator(".forum-detail-content").getByRole("img", { name: "会员专享下载" })).toBeVisible();
    await expect(page.locator("[data-forum-vip-download]")).toHaveCount(0);
    await prisma.membership.update({ where: { id: membershipId }, data: { status: "expired" } });
    await page.reload();
    await expect(page.locator(".forum-detail-content [data-forum-vip-download]")).toHaveCount(2);
  } finally {
    if (membershipId) await prisma.membership.delete({ where: { id: membershipId } });
    await prisma.forumPost.delete({ where: { id: topic.id } });
  }
});

async function expectSearchResult(
  page: Page,
  path: string,
  query: string,
  type: string,
  title: string,
) {
  await page.goto(`${path}?q=${encodeURIComponent(query)}`);
  const result = page.locator(".public-search-result").filter({ hasText: title });
  await expect(result).toHaveCount(1);
  await expect(result.locator(".public-search-result-type")).toHaveText(type);
  await expect(result.locator(".public-search-result-copy strong")).toHaveText(title);
  await expect(result.locator("a")).toHaveCount(0);
  const prefix = path === "/en/search" ? "/en" : "";
  await expect(result).toHaveAttribute("href", new RegExp(`^${prefix}/(software|ai-news|ai-trends|skill-learning|about)(/|$)`));
}

test("shows the admin navigation only to administrators and preserves server authorization", async ({
  page,
}) => {
  const menu = page.locator("header .redesign-account-menu");
  const adminEntry = menu.getByRole("menuitem", { name: "后台管理", exact: true });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "后台管理" })).toHaveCount(0);
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);

  await login(page, userEmail);
  await expect(page).toHaveURL(/\/user/, { timeout: 15_000 });
  await page.goto("/");
  await menu.locator("summary").click();
  await expect(menu.getByRole("menuitem", { name: "用户中心", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "后台管理" })).toHaveCount(0);
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL("/");

  await page.context().clearCookies();
  await login(page, adminEmail);
  await expect(page).toHaveURL(/\/admin/, { timeout: 15_000 });
  await page.goto("/");
  await menu.locator("summary").click();
  await expect(adminEntry).toBeVisible();
  await expect(adminEntry).toHaveAttribute("href", "/admin");
  // The admin panel uses a separate document. Fetching it as a component
  // first would make a single click wait for the dashboard twice.
  const dashboardRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/admin" && request.method() === "GET") {
      dashboardRequests.push(request.resourceType());
    }
  });
  await adminEntry.click();
  await expect(page).toHaveURL("/admin");
  expect(dashboardRequests).toEqual(["document"]);
});

test("returns published public results across all Chinese search channels", async ({
  page,
}) => {
  await expectSearchResult(page, "/search", toolToken, "软件应用", `公开AI工具 ${toolToken}`);
  await expectSearchResult(page, "/search", newsToken, "AI资讯", `公开AI资讯 ${newsToken}`);
  await expectSearchResult(page, "/search", trendToken, "AI趋势", `Published AI Trend ${trendToken}`);
  await expectSearchResult(page, "/search", tutorialToken, "AI教程", `公开AI教程 ${tutorialToken}`);
  await expectSearchResult(page, "/search", "ENHE", "关于我们", "关于恩禾 ENHE AI");
});

test("keeps draft and inactive records out of search", async ({
  page,
}) => {
  for (const token of [draftToken, draftNewsToken, inactiveTutorialToken, missingToken]) {
    await page.goto(`/search?q=${encodeURIComponent(token)}`);
    await expect(page.locator(".public-search-result")).toHaveCount(0);
    await expect(page.getByText("没有找到匹配的公开内容，请尝试其他关键词。")).toBeVisible();
  }
});

test("returns genuine English source content without crossing into draft records", async ({
  page,
}) => {
  await expectSearchResult(
    page,
    "/en/search",
    toolToken,
    "Software",
    `Published AI Tool ${toolToken}`,
  );
  await expectSearchResult(
    page,
    "/en/search",
    newsToken,
    "AI News",
    `Published AI News ${newsToken}`,
  );
  await expectSearchResult(
    page,
    "/en/search",
    trendToken,
    "AI Trend",
    `Published AI Trend ${trendToken}`,
  );
  await expectSearchResult(
    page,
    "/en/search",
    tutorialToken,
    "AI Tutorial",
    `Published AI Tutorial ${tutorialToken}`,
  );

  await page.goto(`/en/search?q=${encodeURIComponent(draftToken)}`);
  await expect(page.locator(".public-search-result")).toHaveCount(0);
});

test("uses formal category relations and canonical list hrefs", async ({
  page,
}) => {
  // The software catalog maps database categories to public filter keys.
  await page.goto("/software?category=video");
  const toolLink = page.getByRole("link", { name: new RegExp(`公开AI工具 ${toolToken}`) }).first();
  await expect(toolLink).toBeVisible();
  await expect(page.getByText(`草稿AI工具 ${draftToken}`)).toHaveCount(0);
  await expect(toolLink).toHaveAttribute("href", `/software/audit-tool-${suffix}`);
  await page.goto("/software?category=efficiency");
  await expect(toolLink).toHaveCount(0);

  await page.goto(`/skill-learning?category=${tutorialCategoryId}`);
  const tutorialLink = page
    .getByRole("link", { name: new RegExp(`公开AI教程 ${tutorialToken}`) })
    .first();
  await expect(tutorialLink).toBeVisible();
  await expect(tutorialLink).toHaveAttribute(
    "href",
    `/skill-learning/audit-tutorial-${suffix}`,
  );
});
