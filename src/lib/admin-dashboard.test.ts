import { describe, expect, it } from "vitest";
import {
  buildContentActivity,
  buildDailyTrendBuckets,
  calculateGrowthPercent,
  calculateRatePercent,
  formatDashboardAmount,
  rankPopularTools,
  buildDashboardLeaderboard,
  summarizeDashboardReceipts,
} from "@/lib/admin-dashboard";

describe("dashboard content rankings", () => {
  it("merges localized product views, ranks each content group, and offers a separate like sort", () => {
    const activity = {
      tools: [
        { id: "tool-a", type: "software" as const, slug: "tool-mq12l5w6", name: "截图制作器", englishName: "Screenshot Maker", _count: { likes: 1 } },
        { id: "tool-b", type: "ai_skill" as const, slug: "ai-skill", name: "需求确认", englishName: "IntentBridge", _count: { likes: 4 } },
        { id: "model-1", type: "ai_model" as const, slug: "local-model", name: "本地模型", _count: { likes: 2 } },
        { id: "unvisited", type: "software" as const, slug: "unvisited", name: "无记录", _count: { likes: 0 } },
      ],
      topics: [
        { id: "topic-1", title: "社区话题", _count: { likes: 3 } },
        { id: "topic-2", title: "旧话题", _count: { likes: 1 } },
      ],
      views: [
        { eventName: "view_tool", path: "/en/software/no-code-chat-screenshot-maker/?campaign=example" },
        { eventName: "view_tool", path: "/software/tool-mq12l5w6" },
        { eventName: "view_tool", path: "/tools/no-code-chat-screenshot-maker" },
        { eventName: "view_tool", path: "/ai-skills/intentbridge" },
        { eventName: "view_tool", path: "/en/ai-models/local-model" },
        { eventName: "view_forum_topic", path: "/en/forum/topic-1" },
        { eventName: "view_tool", path: "/forum/topic-2" },
        { eventName: "view_tool", path: "/software/removed-product" },
      ],
    };
    const byViews = buildContentActivity(activity, "en", "views");
    expect(byViews.tools).toEqual([
      { name: "Screenshot Maker", href: "/en/software/no-code-chat-screenshot-maker", views: 3, likes: 1 },
      { name: "IntentBridge", href: "/en/ai-skills/intentbridge", views: 1, likes: 4 },
    ]);
    expect(byViews.models).toEqual([{ name: "本地模型", href: "/en/ai-models/local-model", views: 1, likes: 2 }]);
    expect(byViews.topics).toEqual([
      { name: "社区话题", href: "/en/forum/topic-1", views: 1, likes: 3 },
      { name: "旧话题", href: "/en/forum/topic-2", views: 0, likes: 1 },
    ]);
    expect(buildContentActivity(activity, "zh", "likes").tools.map((item) => item.href))
      .toEqual(["/ai-skills/intentbridge", "/software/no-code-chat-screenshot-maker"]);
  });
});

describe("admin dashboard helpers", () => {
  it("calculates user growth with safe zero handling", () => {
    expect(calculateGrowthPercent(15, 10)).toBe(50);
    expect(calculateGrowthPercent(3, 0)).toBeNull();
    expect(calculateGrowthPercent(0, 0)).toBeNull();
    expect(calculateGrowthPercent(5, 10)).toBe(-50);
  });

  it("formats dashboard amount without losing cents", () => {
    expect(formatDashboardAmount("1288.5")).toBe("CNY 1288.50");
    expect(formatDashboardAmount(null)).toBe("CNY 0.00");
  });

  it("ranks popular tools by combined download and usage counts", () => {
    const ranked = rankPopularTools([
      { name: "A", downloadCount: 10, usageCount: 1 },
      { name: "B", downloadCount: 3, usageCount: 20 },
      { name: "C", downloadCount: 3, usageCount: 4 }
    ]);

    expect(ranked.map((tool) => tool.name)).toEqual(["B", "A", "C"]);
    expect(ranked[0].score).toBe(23);
  });

  it("calculates rates with zero-safe percentage output", () => {
    expect(calculateRatePercent(3, 12)).toBe(25);
    expect(calculateRatePercent(0, 12)).toBe(0);
    expect(calculateRatePercent(5, 0)).toBeNull();
    expect(calculateRatePercent(1, 1000)).toBe(0.1);
  });

  it("assigns revenue to Beijing dates across the UTC afternoon boundary", () => {
    const buckets = buildDailyTrendBuckets(new Date("2026-12-09T16:00:00Z"), 2, [
      { date: new Date("2026-12-10T15:59:59Z"), amount: 9.99, count: 1 },
      { date: new Date("2026-12-10T16:00:00Z"), amount: -2.50, count: 1 },
    ]);
    expect(buckets.map(({ date, amount }) => [date, amount])).toEqual([
      ["2026-12-10", 9.99], ["2026-12-11", -2.50],
    ]);
  });

  it("counts verified receipts and finalized refunds by their own times and counts each refunded order once", () => {
    const paidAt = new Date("2026-12-10T15:59:59Z");
    const refundedAt = new Date("2026-12-10T16:30:00Z");
    const now = new Date("2026-12-10T18:00:00Z");
    const empty = { paymentProof: null, paymentTransaction: null, paidAt: null, refundRecords: [] };
    const result = summarizeDashboardReceipts([
      {
        ...empty, orderStatus: "cancelled", amount: 40,
        paymentTransaction: { status: "refunded", amount: 40, paidAt, refundedAt, refundRecordId: "r-2" },
        refundRecords: [
          { id: "r-1", status: "completed", amount: 8, completedAt: refundedAt },
          { id: "r-2", status: "completed", amount: 4, completedAt: null },
          { id: "r-3", status: "pending", amount: 22, completedAt: null },
        ],
      },
      { ...empty, orderStatus: "activated", amount: 500 },
      { ...empty, orderStatus: "paid", amount: 9.9 },
      { ...empty, orderStatus: "activated", amount: 5, paidAt: now },
      {
        ...empty, orderStatus: "pending_review", amount: 6,
        paymentProof: { reviewStatus: "approved", reviewedAt: refundedAt },
        refundRecords: [{ id: "r-4", status: "completed", amount: 1, completedAt: null }],
      },
    ], now);

    expect(result).toMatchObject({
      paidOrderCount: 4, refundedOrderCount: 2, netRevenue: 47.90, undatedMovements: 2,
    });
    expect(result.movements.map(({ date, amount }) => [date.toISOString(), amount])).toEqual([
      [paidAt.toISOString(), 40], [refundedAt.toISOString(), -8], [refundedAt.toISOString(), -4],
      [now.toISOString(), 5], [refundedAt.toISOString(), 6],
    ]);
  });

  it("counts historical and public file downloads without adding overlapping logs or ranking purchase counters", () => {
    const products = [
      { id: "skill", name: "A", type: "ai_skill" as const, downloadCount: 100, usageCount: 0 },
      { id: "model", name: "B", type: "ai_model" as const, downloadCount: 0, usageCount: 0 },
      { id: "online", name: "C", type: "online" as const, downloadCount: 0, usageCount: 0 },
      { id: "draftless", name: "D", type: "software" as const, downloadCount: 41, usageCount: 0 },
    ];
    const leaderboard = buildDashboardLeaderboard(products, [
      { id: "old-file", toolId: null, primaryFor: null, downloadCount: 5 },
      { id: "current-file", toolId: null, primaryFor: { id: "skill" }, downloadCount: 7 },
      { id: "shared-file", toolId: "skill", primaryFor: { id: "model" }, downloadCount: 9 },
      { id: "orphan-file", toolId: null, primaryFor: null, downloadCount: 1 },
    ], [
      { toolId: "skill", fileId: "old-file", count: 5, testCount: 0 },
      { toolId: "skill", fileId: "current-file", count: 3, testCount: 1 },
      { toolId: "model", fileId: "shared-file", count: 2, testCount: 0 },
    ], [{ toolId: "online", count: 16 }]);

    expect(leaderboard.rankedTools.map(({ id, downloadCount, usageCount }) => [id, downloadCount, usageCount])).toEqual([
      ["online", 0, 16], ["skill", 11, 0], ["model", 2, 0],
    ]);
    expect(leaderboard.unattributedDownloads).toBe(8);
  });

  it("builds daily trend buckets with missing days filled", () => {
    const buckets = buildDailyTrendBuckets(
      new Date("2026-05-20T00:00:00.000Z"),
      3,
      [
        { date: new Date("2026-05-20T09:00:00.000Z"), amount: 10, count: 1 },
        { date: new Date("2026-05-22T11:00:00.000Z"), amount: 7.5, count: 2 }
      ]
    );

    expect(buckets).toEqual([
      { date: "2026-05-20", amount: 10, count: 1 },
      { date: "2026-05-21", amount: 0, count: 0 },
      { date: "2026-05-22", amount: 7.5, count: 2 }
    ]);
  });
});
