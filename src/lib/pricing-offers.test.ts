import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPricingOfferItems,
  renderPricingMarkdown,
  type PricingCatalogTool,
} from "@/lib/pricing-offers";
import { buildPricingOfferCatalogSchema } from "@/app/pricing/page-shell";

function makeTool(
  overrides: Partial<PricingCatalogTool> & Pick<PricingCatalogTool, "slug">,
): PricingCatalogTool {
  return {
    name: overrides.slug,
    englishName: null,
    type: "software",
    status: "published",
    shortDescription: "A public AI tool for real workflows.",
    content: "",
    category: { name: "AI software" },
    isDownloadPaid: true,
    downloadPrice: 0,
    tutorials: [],
    priceSpecs: [
      {
        id: `${overrides.slug}-price`,
        name: "Default access",
        price: 9.9,
        sortOrder: 0,
        status: "active",
      },
    ],
    ...overrides,
  };
}

const currentPublicTools: PricingCatalogTool[] = [
  makeTool({
    slug: "infinitetalk-ai",
    name: "InfiniteTalk AI数字人口播视频",
    englishName: "InfiniteTalk AI talking video generator",
  }),
  makeTool({
    slug: "faceswap-studio-ai",
    name: "FaceSwap Studio｜本地人像合成研究工具",
    englishName: "FaceSwap Studio",
  }),
  makeTool({
    slug: "consultation-fixture",
    name: "ChatGPT Plus 使用与订阅咨询",
    englishName: "ChatGPT Plus usage and subscription guidance",
    type: "online",
    category: { name: "AI账号服务" },
    isDownloadPaid: false,
    priceSpecs: [
      {
        id: "chatgpt-plus-monthly",
        name: "月度方案",
        price: 195,
        sortOrder: 0,
        status: "active",
      },
      {
        id: "chatgpt-plus-assisted",
        name: "协助方案",
        price: 200,
        sortOrder: 1,
        status: "active",
      },
      {
        id: "chatgpt-plus-retired",
        name: "停用方案",
        price: 180,
        sortOrder: 2,
        status: "disabled",
      },
    ],
  }),
  makeTool({
    slug: "ai-monetization-side-hustle-course",
    name: "AI副业实操课｜从工具到项目",
    englishName: "Practical AI side project course",
    type: "skill_learning",
    category: { name: "AI技能学习" },
    isDownloadPaid: false,
    tutorials: [{ status: "active" }],
    priceSpecs: [],
  }),
];

it("keeps media filenames and URLs out of English pricing descriptions and machine-readable offers", () => {
  const tool = makeTool({
    slug: "video-editor-example", name: "剪辑工具", englishName: "Example Video Editor",
    shortDescription: "在本地剪辑视频。", isDownloadPaid: false,
    content: "中文介绍\n\n![file.webp](https://cdn.example.test/public/ai/tool/images/showcase/large/preview/enhe/photo/file.webp)",
  });
  const items = buildPricingOfferItems([tool], "en");
  expect(items[0].localized.description).toContain("Example Video Editor");
  expect(renderPricingMarkdown(items)).not.toContain("file.webp");
});

describe("pricing offers", () => {
  it.each(["zh", "en"] as const)("links catalog offers directly to canonical tool pages in %s", (locale) => {
    const prefix = locale === "en" ? "/en" : "";
    const offers = buildPricingOfferItems([
      makeTool({ slug: "ai", name: "Locmodel", englishName: "Locmodel" }),
      makeTool({ slug: "ai-skill", type: "ai_skill", name: "IntentBridge" }),
    ], locale);
    expect(offers.map(({ path }) => path)).toEqual([
      `${prefix}/software/locmodel`,
      `${prefix}/ai-skills/intentbridge`,
    ]);
  });

  it("builds one public catalog for software, account services, and visible courses", () => {
    const offers = buildPricingOfferItems(
      [
        ...currentPublicTools,
        makeTool({ slug: "draft-tool", status: "draft" }),
        makeTool({
          slug: "course-without-lessons",
          type: "skill_learning",
          tutorials: [],
        }),
      ],
      "zh",
    );

    expect(offers.map((item) => item.slug)).toEqual(
      currentPublicTools.map((item) => item.slug),
    );
    expect(offers.find((item) => item.slug === "consultation-fixture")?.path).toBe(
      "/account-services/consultation-fixture",
    );
    expect(
      offers.find((item) => item.slug === "ai-monetization-side-hustle-course")
        ?.path,
    ).toBe("/skill-learning/ai-monetization-side-hustle-course");
  });

  it("keeps every active price specification and excludes disabled prices", () => {
    const chatgptPlus = buildPricingOfferItems(currentPublicTools, "en").find(
      (item) => item.slug === "consultation-fixture",
    );

    expect(chatgptPlus?.offers.map((offer) => offer.price)).toEqual([195, 200]);
  });

  it("omits the audited subscription from the purchase catalog while its delivery terms are reviewed", () => {
    const covered = makeTool({ slug: "chatgpt-plus-100", type: "online" });
    expect(buildPricingOfferItems([covered], "zh")).toEqual([]);
    expect(buildPricingOfferItems([covered], "en")).toEqual([]);
  });

  it("keeps an offline prompt product out of public offers", () => {
    const retiredProduct = makeTool({
      slug: "ai-prompt-management-system-418-bilingual-prompts-for-writing-seo-and-ai-creation",
      status: "offline",
    });

    expect(buildPricingOfferItems([retiredProduct], "en")).toEqual([]);
  });

  it("routes local-model offers to model detail pages and preserves deployment guidance", () => {
    const model = buildPricingOfferItems([
      makeTool({
        slug: "local-model-demo",
        name: "Local model demo",
        englishName: "Local model demo",
        type: "ai_model",
        shortDescription: "A free local model package.",
        category: { name: "Local deployment" },
      }),
    ], "en")[0];

    expect(model).toMatchObject({
      path: "/en/ai-models/local-model-demo",
      type: "ai_model",
      localized: {
        delivery: "Local model download follows the payment status and delivery notes on the order page",
      },
    });
    expect(model?.localized.description).toContain("hardware requirements");
  });

  it("keeps repository-only and unreviewed workflows out of download offers", () => {
    const linkOnly = makeTool({
      slug: "workflow-link-only",
      type: "ai_workflow",
      isDownloadPaid: false,
      downloadPrice: 0,
      downloadFileId: null,
      aiWorkflowCandidate: { status: "published", fileId: null },
    });
    const awaitingReview = makeTool({
      slug: "workflow-awaiting-review",
      type: "ai_workflow",
      isDownloadPaid: false,
      downloadPrice: 0,
      downloadFileId: "file-1",
      aiWorkflowCandidate: { status: "pending_pricing", fileId: "file-1" },
    });
    const publishedPackage = makeTool({
      slug: "workflow-published-package",
      type: "ai_workflow",
      isDownloadPaid: false,
      downloadPrice: 0,
      downloadFileId: "file-2",
      aiWorkflowCandidate: { status: "published", fileId: "file-2" },
    });

    expect(buildPricingOfferItems([linkOnly, awaitingReview, publishedPackage], "en").map(({ slug }) => slug)).toEqual([
      "workflow-published-package",
    ]);
  });

  it("emits every active offer from the shared catalog in OfferCatalog schema", () => {
    const items = buildPricingOfferItems(currentPublicTools, "en");
    const schema = buildPricingOfferCatalogSchema("en", items);

    expect(schema.itemListElement).toHaveLength(5);
    expect(
      schema.itemListElement.filter((item) =>
        item.url.includes("/account-services/consultation-fixture"),
      ).map((item) => item.price),
    ).toEqual(["195.00", "200.00"]);
    expect(
      schema.itemListElement.find((item) =>
        item.url.includes("/skill-learning/ai-monetization-side-hustle-course"),
      )?.price,
    ).toBe("0.00");
    expect(schema.itemListElement.every((item) => !("availability" in item))).toBe(
      true,
    );
  });

  it("renders pricing.md from the same catalog without a misleading paid-only claim", () => {
    const markdown = renderPricingMarkdown(
      buildPricingOfferItems(currentPublicTools, "en"),
    );

    expect(markdown).toContain("current public software, account service, and course offers");
    expect(markdown).not.toContain("current ENHE AI paid software");
    expect(markdown).not.toContain("ai-prompt-management");
    expect(markdown).toContain("- Offer: Service option 1 | CNY 195.00");
    expect(markdown).toContain("- Offer: Service option 2 | CNY 200.00");
    expect(markdown).not.toMatch(/free prompt workspace/i);
    expect(markdown).toContain("Automatic payments unlock access after successful confirmation");
    expect(markdown).toContain("upload proof only when");
    expect(markdown).not.toContain("Payment proof review is required before");
    expect(markdown).toContain("- Email: amen.enhe@gmail.com");
    expect(markdown).not.toContain("ENHEAI.life@protonmail.com");
  });

  it.each(["zh", "en"] as const)("does not tell every paid customer to wait for manual review (%s)", (locale) => {
    const offers = buildPricingOfferItems(currentPublicTools, locale);
    for (const offer of offers.filter((item) => item.offers.some((price) => price.price > 0))) {
      expect(offer.localized.delivery).toContain(locale === "zh" ? "订单付款状态和交付说明" : "payment status and delivery notes");
      expect(offer.localized.delivery).not.toMatch(/付款审核后|after payment review/i);
    }
  });

  it("serves pricing.md from the live shared catalog instead of a drifting build snapshot", () => {
    const routePath = join(process.cwd(), "src/app/pricing.md/route.ts");
    const pricingPage = readFileSync(
      join(process.cwd(), "src/app/pricing/page-shell.tsx"),
      "utf8",
    );

    expect(existsSync(routePath)).toBe(true);
    expect(existsSync(join(process.cwd(), "public/pricing.md"))).toBe(false);

    const route = readFileSync(routePath, "utf8");
    expect(route).toContain('getPricingOfferItems("en")');
    expect(route).toContain("renderPricingMarkdown");
    expect(route).toContain('content-type": "text/markdown; charset=utf-8"');
    expect(route).toContain("stale-while-revalidate=300");
    expect(pricingPage).toContain('import { connection } from "next/server"');
    expect(pricingPage).toContain("await connection()");
  });
});
