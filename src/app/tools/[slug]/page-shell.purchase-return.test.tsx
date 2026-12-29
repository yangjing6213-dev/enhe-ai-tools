import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  findTool: vi.fn(),
  findPurchase: vi.fn(),
  findTools: vi.fn(async (_query?: unknown) => [] as Array<{ id: string; slug: string; name: string; englishName: string; type: string }>),
  countCreatorProducts: vi.fn(async () => 0),
  findCreatorRatings: vi.fn(async () => [] as { rating: number }[]),
  createOrder: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({
  prisma: {
    tool: { findUnique: mocks.findTool, findMany: mocks.findTools, count: mocks.countCreatorProducts },
    toolPurchase: { findUnique: mocks.findPurchase },
    comment: { findMany: mocks.findCreatorRatings },
    aiWorkflowVersionPurchase: { findFirst: vi.fn(async () => null) },
  },
}));
vi.mock("@/lib/public-content", () => ({
  resolvePublicToolSlug: vi.fn(async () => ({ id: "tool-1", canonicalSlug: "purchase-fixture" })),
}));
vi.mock("@/app/actions", () => ({
  createCommentAction: vi.fn(),
  deletePublicCommentAction: vi.fn(),
  createSoftwareDownloadOrderAction: mocks.createOrder,
  sendCreatorMessageAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
  permanentRedirect: (href: string) => { throw new Error(`NEXT_REDIRECT:${href}`); },
  useRouter: () => ({ prefetch: vi.fn() }),
}));

import { ToolDetailPageShell } from "./page-shell";

function toolFixture(type: "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow") {
  return {
    id: "tool-1",
    slug: "purchase-fixture",
    name: "Purchase Fixture",
    englishName: "Purchase Fixture",
    type,
    status: "published",
    shortDescription: "A product for testing the purchase flow.",
    content: "Review the product details before purchasing.",
    isDownloadPaid: true,
    downloadPrice: 29,
    downloadCount: 0,
    usageCount: 0,
    downloadFile: null,
    category: null,
    priceSpecs: [{ id: "offer-1", name: "Standard", price: 29, sortOrder: 0, status: "active" }],
    tagLinks: [],
    tutorials: [],
    faqs: [],
    changelogs: [],
    comments: [],
    screenshots: [],
    supportedAgents: [],
    aiWorkflowCandidate: type === "ai_workflow" ? {
      status: "published",
      fileId: null,
      repositoryUrl: "https://github.com/example/workflow",
      repositoryOwner: "example",
      repositoryName: "workflow",
      projectType: "workflow",
      topic: null,
      licenseSpdx: null,
      packageVersion: null,
      packageSize: null,
      githubStars: 0,
      starsUpdatedAt: null,
      failureReason: null,
      verifiedEnvironments: [],
    } : null,
    aiWorkflowReviews: [],
  };
}

function elements(node: React.ReactNode): React.ReactElement<Record<string, unknown>>[] {
  return React.Children.toArray(node).flatMap((child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return [];
    return [child, ...elements(child.props.children as React.ReactNode)];
  });
}

const products = [
  { type: "software", path: "/software", panelId: "download-purchase" },
  { type: "online", path: "/account-services", panelId: "service-purchase" },
  { type: "skill_learning", path: "/skill-learning", panelId: "download-purchase" },
  { type: "ai_skill", path: "/ai-skills", panelId: "download-purchase" },
] as const;
const productTypes = ["software", "online", "skill_learning", "ai_skill", "ai_workflow"] as const;

describe.each(["zh", "en"] as const)("%s product purchase login return", (locale) => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("React", React);
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/test");
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.findPurchase.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("puts download access directly after the product title", async () => {
    mocks.findTool.mockResolvedValue(toolFixture("software"));
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: "software" });
    const nodes = elements(page);
    const title = nodes.findIndex((element) => element.type === "h1");

    expect(title).toBeGreaterThanOrEqual(0);
    const access = nodes[title + 1];
    expect(access?.props["aria-label"]).toBe(locale === "en" ? "Product access" : "产品获取方式");
    expect(elements(access).some((element) => element.props.href === "#tool-purchase")).toBe(true);
  });

  it.each([...productTypes, "ai_model", "comfyui_workflow"] as const)("shows the authored %s value directly below the summary in the selected language", async (type) => {
    const fixture = {
      ...toolFixture(type),
      valueProposition: "批量整理素材，省去逐个归档的步骤。",
      englishValueProposition: "Organize assets in batches without filing them one at a time.",
      version: "v9.1",
    };
    mocks.findTool.mockResolvedValue(fixture);
    const page = await ToolDetailPageShell({ slug: fixture.slug, forceLocale: locale, expectedType: type });
    const summary = elements(page).find(element => element.props.className === "tool-detail-summary");
    const paragraphs = elements(summary).filter(element => element.type === "p");
    const index = paragraphs.findIndex(element => element.props.children === fixture.shortDescription);

    expect(index).toBeGreaterThanOrEqual(0);
    const value = renderToStaticMarkup(paragraphs[index + 1]);
    expect(value).toContain(locale === "en" ? "Value" : "价值");
    expect(value).toContain(locale === "en" ? fixture.englishValueProposition : fixture.valueProposition);
    expect(value).not.toContain(locale === "en" ? fixture.valueProposition : fixture.englishValueProposition);
    expect(renderToStaticMarkup(page)).not.toMatch(/商品版本|Product version/);
  });

  it("omits a blank or redundant value without substituting another language", async () => {
    const fixture = toolFixture("software");
    for (const copy of ["  ", fixture.shortDescription]) {
      mocks.findTool.mockResolvedValue({
        ...fixture,
        valueProposition: locale === "zh" ? copy : "其他语言",
        englishValueProposition: locale === "en" ? copy : "Other language",
      });
      const page = await ToolDetailPageShell({ slug: fixture.slug, forceLocale: locale, expectedType: "software" });
      const summary = elements(page).find(element => element.props.className === "tool-detail-summary");
      const html = renderToStaticMarkup(summary);
      expect(html).not.toMatch(/其他语言|Other language|价值|Value/);
      expect(html.split(fixture.shortDescription)).toHaveLength(2);
    }
  });

  it("links the mobile purchase bar to the existing purchase panel", async () => {
    mocks.findTool.mockResolvedValue(toolFixture("software"));
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: "software" });
    const bar = elements(page).find((element) => element.props.className === "tool-detail-mobile-purchase-bar");

    expect(bar).toBeDefined();
    expect(renderToStaticMarkup(bar)).toContain("¥29.00");
    expect(elements(bar).some((element) => element.props.href === "#tool-purchase")).toBe(true);
  });

  it("shows membership access in the mobile bar without a standalone offer", async () => {
    mocks.findTool.mockResolvedValue({ ...toolFixture("software"), isMemberOnly: true, securityReviewedAt: new Date("2026-11-11") });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: "software" });
    const bar = elements(page).find((element) => element.props.className === "tool-detail-mobile-purchase-bar");

    expect(bar).toBeDefined();
    expect(renderToStaticMarkup(bar)).toContain(locale === "en" ? "Members-only download" : "会员专享下载");
    expect(renderToStaticMarkup(bar)).not.toContain("¥29.00");
    const refund = elements(page).find(element => element.props["data-refund-guarantee"]);
    expect(renderToStaticMarkup(refund)).toContain(locale === "en" ? "membership order" : "会员订单");
    expect(renderToStaticMarkup(refund)).toContain(`href="${locale === "en" ? "/en" : ""}/legal/membership-refund"`);
    expect(renderToStaticMarkup(page)).toMatch(/product-safety-info-card[\s\S]*?<\/div><div class="product-refund-policy-card"/);
    expect(elements(bar).some((element) => element.props.href === "#tool-purchase")).toBe(true);
  });

  it.each(products)("returns guests to the same $type purchase panel after login", async ({ type, path, panelId }) => {
    mocks.findTool.mockResolvedValue(toolFixture(type));
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: type });
    const panel = elements(page).find((element) => element.props.id === "tool-purchase");
    expect(panel).toBeDefined();
    const purchaseElements = elements(panel);
    const localePrefix = locale === "en" ? "/en" : "";
    const returnTo = `${localePrefix}${path}/purchase-fixture#tool-purchase`;
    const html = renderToStaticMarkup(panel);

    expect(html).toContain(`href="${localePrefix}/login?returnTo=${encodeURIComponent(returnTo)}"`);
    expect(html).toContain(locale === "en" ? "Click to purchase" : "点击购买");
    expect(html).toContain(`id="${panelId}"`);
    expect(html).toContain("¥29.00");
    expect(html).not.toContain('data-analytics-event="begin_checkout"');
    expect(purchaseElements.some((element) => element.type === "form")).toBe(false);
    expect(mocks.findPurchase).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it.each(products)("keeps the real $type purchase form for signed-in customers", async ({ type, panelId }) => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.findTool.mockResolvedValue(toolFixture(type));
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: type });
    const panel = elements(page).find((element) => element.props.id === "tool-purchase");
    const form = elements(panel).find((element) => element.type === "form");

    expect(form?.props.id).toBe(panelId);
    expect(form?.props.action).toBe(mocks.createOrder);
    expect(form?.props["data-analytics-event"]).toBe("begin_checkout");
    expect(elements(form).find((element) => element.props.name === "toolId")?.props.value).toBe("tool-1");
    expect(elements(form).find((element) => element.props.name === "priceSpecId")?.props.value).toBe("offer-1");
    expect(elements(form).find((element) => element.props.name === "paymentMethod")?.props.defaultValue).toBe("wechat");
    expect(renderToStaticMarkup(panel)).not.toContain("/login?returnTo=");
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("shows the reviewed account service as consultation only", async () => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.findTool.mockResolvedValue({
      ...toolFixture("online"), slug: "chatgpt-plus-100",
      valueProposition: "暂停展示的价值文案", englishValueProposition: "Paused value copy",
      tagLinks: [{ tag: { id: "promised-ban", name: "不封号" } }],
      priceSpecs: [{ id: "offer-1", name: "卡密自助", price: 195, sortOrder: 0, status: "active" }],
    });
    const page = await ToolDetailPageShell({ slug: "chatgpt-plus-100", forceLocale: locale, expectedType: "online" });
    const html = renderToStaticMarkup(page);
    expect(html).toContain(locale === "en" ? "New orders are paused" : "暂停接受新订单");
    expect(html).not.toContain('id="service-purchase"');
    expect(html).not.toContain('class="tool-detail-mobile-purchase-bar"');
    expect(html).not.toContain('"price":"195.00"');
    expect(html).not.toContain("不封号");
    expect(html).not.toMatch(/暂停展示的价值文案|Paused value copy/);
  });

  it.each(productTypes)("hides the download count on %s product details", async (type) => {
    mocks.findTool.mockResolvedValue({ ...toolFixture(type), downloadCount: 703, usageCount: 37 });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: type });
    const html = renderToStaticMarkup(page);

    expect(html).not.toContain("703");
    expect(html).not.toMatch(/下载次数|download count/i);
  });

  it.each(["software", "ai_model", "comfyui_workflow", "ai_skill"] as const)("tracks every public free %s download link without router prefetch", async (type) => {
    const href = "https://downloads.example.com/free.zip";
    mocks.findTool.mockResolvedValue({
      ...toolFixture(type), isDownloadPaid: false, downloadPrice: 0, priceSpecs: [],
      downloadFile: { id: "file-1", fileName: "free.zip", filePath: href, fileUrl: href },
    });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: type });
    const html = renderToStaticMarkup(page);
    const trackedHref = "/api/tools/tool-1/public-download?index=0";

    expect(html.match(/href="\/api\/tools\/tool-1\/public-download\?index=0"/g)).toHaveLength(type === "ai_skill" ? 2 : 3);
    expect(html).not.toContain(`href="${href}"`);
    expect(elements(page).filter(element => element.type === "a" && element.props.href === trackedHref)).toHaveLength(2);
    expect(html).toContain(locale === "en" ? "Download Free" : "免费下载");
  });

  it("tracks each configured public mirror separately while the main button opens the link section", async () => {
    const content = "https://downloads.example.com/free.zip\nhttps://mirror.example.com/free.zip";
    mocks.findTool.mockResolvedValue({
      ...toolFixture("software"), isDownloadPaid: false, downloadPrice: 0, priceSpecs: [],
      downloadFile: { id: "file-1", fileName: "free.zip", filePath: content, fileUrl: content },
    });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: "software" });
    const html = renderToStaticMarkup(page);

    expect(html).toContain('href="/api/tools/tool-1/public-download?index=0"');
    expect(html).toContain('href="/api/tools/tool-1/public-download?index=1"');
    expect(html).toContain('href="#download-links"');
    expect(html).not.toContain('href="https://downloads.example.com/free.zip"');
    expect(html).not.toContain('href="https://mirror.example.com/free.zip"');
  });

  it.each([
    { type: "online", purchased: false }, { type: "online", purchased: true },
    { type: "skill_learning", purchased: false }, { type: "skill_learning", purchased: true },
  ] as const)("keeps positive-price $type delivery protected (purchased=$purchased)", async ({ type, purchased }) => {
    const href = "https://downloads.example.com/purchased-content.zip";
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.findPurchase.mockResolvedValue(purchased ? { id: "purchase-1" } : null);
    mocks.findTool.mockResolvedValue({
      ...toolFixture(type), isDownloadPaid: false, downloadPrice: 0,
      downloadFile: { id: "file-1", fileName: "purchased-content.zip", filePath: href, fileUrl: href },
    });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: type });
    const html = renderToStaticMarkup(page);

    expect(html).not.toContain("/public-download");
    expect(html).not.toContain(href);
    if (purchased) expect(html).toContain('href="/api/tools/tool-1/download"');
    else expect(html).not.toContain('id="download-links"');
  });

  it("shows creator identity and the five latest published works beside product support cards", async () => {
    const works = Array.from({ length: 5 }, (_, index) => ({
      id: `work-${index + 1}`,
      slug: `recent-work-${index + 1}`,
      name: `最新作品 ${index + 1}`,
      englishName: `Recent work ${index + 1}`,
      type: "software",
    }));
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.findTool.mockResolvedValue({
      ...toolFixture("software"),
      creator: { id: "creator-1", nickname: "作者示例", avatar: null, creatorBio: "创作者简介" },
      securityReviewedAt: new Date("2026-11-11T00:00:00.000Z"),
      supportedAgents: ["Codex", "Cursor"],
    });
    mocks.countCreatorProducts.mockResolvedValue(8);
    mocks.findCreatorRatings.mockResolvedValue([{ rating: 4 }]);
    mocks.findTools.mockImplementation(async (query) =>
      (query as { where?: { creatorId?: string } } | undefined)?.where?.creatorId ? works : [],
    );

    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: "zh", expectedType: "software" });
    const html = renderToStaticMarkup(page);
    const agentsIndex = html.indexOf('aria-label="适用 AI 智能体"');
    const safetyIndex = html.indexOf("信任与安全");
    const refundIndex = html.indexOf("退款保障");

    expect(html).toContain('class="tool-detail-product-layout has-creator"');
    expect(agentsIndex).toBeGreaterThan(-1);
    expect(agentsIndex).toBeLessThan(safetyIndex);
    expect(safetyIndex).toBeLessThan(refundIndex);
    expect(html).toContain("作者示例");
    expect(html).toContain("1 条作品评分");
    expect(mocks.findCreatorRatings).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: { not: "creator-1" }, user: { role: "user", isTestData: false } }),
      distinct: ["userId", "toolId"],
    }));
    expect(html).toContain("共 8 个已发布作品");
    expect(html).toContain("lucide-shield-check");
    expect(html).toContain("product-safety-info-icon");
    expect(html).toContain("通过人工和AI安全验证");
    expect(html).toContain("安装前请核对文件来源和系统要求");
    const supportLayout = elements(page).find((element) => element.props.className === "tool-detail-product-layout has-creator");
    expect(elements(supportLayout).some((element) => element.props.id === "tool-purchase")).toBe(true);
    expect(html.indexOf('id="tool-purchase"')).toBeLessThan(html.indexOf('id="tool-support"'));
    expect(html).toContain('href="#tool-requirements"');
    expect(html).toContain("查看购买方案");
    for (const work of works) expect(html).toContain(work.name);
    expect(mocks.findTools).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creatorId: "creator-1", status: "published" }),
      orderBy: { createdAt: "desc" },
      take: 5,
    }));
  });

  it("uses a consistent half-width payment selector and purchase button for paid downloads", async () => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.findTool.mockResolvedValue({ ...toolFixture("software"), creator: null });
    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: "zh", expectedType: "software" });
    const panel = elements(page).find((element) => element.props.id === "tool-purchase");
    const html = renderToStaticMarkup(panel);

    expect(html).toContain("点击购买");
    expect(html).toContain("选择支付方式，支付成功后系统会自动解锁该工具的下载链接内容。");
    expect(html).toContain("tool-detail-purchase-submit");
  });

  it("explains that a free product has no separate charge while keeping creator layout", async () => {
    mocks.findTool.mockResolvedValue({
      ...toolFixture("ai_skill"),
      isDownloadPaid: false,
      downloadPrice: 0,
      priceSpecs: [],
      creator: { id: "creator-1", nickname: "作者示例", avatar: null, creatorBio: "创作者简介" },
      supportedAgents: ["Codex"],
    });

    const page = await ToolDetailPageShell({ slug: "purchase-fixture", forceLocale: locale, expectedType: "ai_skill" });
    const html = renderToStaticMarkup(page);

    expect(html).toContain('class="tool-detail-product-layout has-creator"');
    expect(html).toContain("product-supported-agents-card");
    expect(html).toContain(locale === "en" ? "Refund guarantee" : "退款保障");
    expect(html).toContain(locale === "en" ? "no separate charge" : "不单独收费");
  });
});
