import { Prisma, type ToolType } from "@prisma/client";
import { analyticsFunnelSteps } from "@/lib/analytics";
import { forumTopicViewEvent } from "@/lib/analytics-client";
import {
  buildDailyTrendBuckets,
  buildDashboardLeaderboard,
  calculateGrowthPercent,
  calculateRatePercent,
  getDashboardWindows,
  summarizeDashboardReceipts,
} from "@/lib/admin-dashboard";
import { prisma } from "@/lib/db";
import { hasAutomatedUserAgent, productDeliveryEvents, productDeliveryMeasurementVersion } from "@/lib/product-delivery-metrics";

export const pendingPaymentReviewWhere = { reviewStatus: "pending" } as const;

export type DownloadSearchParams = {
  downloadView?: string;
  downloadRole?: string;
  downloadQ?: string;
  downloadPage?: string;
  activitySort?: string;
};

const productSelect = { id: true, name: true, englishName: true, type: true, slug: true, status: true } as const;
const accountSelect = { id: true, nickname: true, role: true } as const;
const downloadOrder = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.DownloadLogOrderByWithRelationInput[];

// Access logs can precede delivery errors. Never merge them into the prepared-response count.
export async function getAdminDownloadHistory(params: DownloadSearchParams, db: Prisma.TransactionClient = prisma, now = new Date()) {
  const view = params.downloadView === "access" ? "access" : "responses";
  const role = params.downloadRole === "admin" || params.downloadRole === "user" ? params.downloadRole : undefined;
  const q = typeof params.downloadQ === "string" ? params.downloadQ.trim().slice(0, 80) : "";
  const match = { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const byUser: Prisma.UserWhereInput = { OR: [{ nickname: match }, { id: { endsWith: match.contains } }] };
  const byProduct: Prisma.ToolWhereInput = { OR: [{ name: match }, { englishName: match }, { slug: match }] };
  const account: Prisma.UserWhereInput = { isTestData: false, role };
  const createdAt = { lte: now };
  const pageSize = 10;
  function paginate(total: number) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const requested = Number(params.downloadPage);
    const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
    return { total, page, pages, q, role, view, skip: (page - 1) * pageSize };
  }

  if (view === "access") {
    const where: Prisma.DownloadLogWhereInput = {
      createdAt, user: account,
      ...(q ? { OR: [{ user: byUser }, { tool: byProduct }] } : {}),
    };
    const paging = paginate(await db.downloadLog.count({ where }));
    const logs = await db.downloadLog.findMany({
      where, orderBy: downloadOrder, take: pageSize, skip: paging.skip,
      select: { id: true, createdAt: true, user: { select: accountSelect }, tool: { select: productSelect } },
    });
    return { ...paging, rows: logs.map(row => ({ ...row, kind: "access" as const })) };
  }

  const publicPath = "/api/tools/[id]/public-download";
  const matchingTools = q ? await db.tool.findMany({ where: byProduct, select: { id: true } }) : [];
  const where: Prisma.AnalyticsEventWhereInput = {
    eventName: "product_download_response_prepared", entityType: "tool", entityId: { not: null },
    path: { in: [publicPath, "/api/tools/[id]/download"] }, createdAt,
    AND: [
      { metadata: { path: ["measurementVersion"], equals: productDeliveryMeasurementVersion } },
      { metadata: { path: ["automated"], equals: false } },
      { OR: [
        { metadata: { path: ["isTestData"], equals: Prisma.AnyNull } },
        { metadata: { path: ["isTestData"], equals: false } },
      ] },
      role ? { user: account } : { OR: [{ userId: null }, { user: account }] },
      ...(q ? [{ OR: [{ user: byUser }, { entityId: { in: matchingTools.map(t => t.id) } }] }] : []),
    ],
  };
  const paging = paginate(await db.analyticsEvent.count({ where }));
  const responses = await db.analyticsEvent.findMany({
    where, orderBy: downloadOrder, take: pageSize, skip: paging.skip,
    select: { id: true, createdAt: true, path: true, entityId: true, user: { select: accountSelect } },
  });
  const ids = [...new Set(responses.flatMap(row => row.entityId ? [row.entityId] : []))];
  const tools = ids.length ? await db.tool.findMany({ where: { id: { in: ids } }, select: productSelect }) : [];
  const products = new Map(tools.map(t => [t.id, t]));
  return {
    ...paging,
    rows: responses.map(({ id, createdAt, user, path, entityId }) => ({
      id, createdAt, user, tool: products.get(entityId ?? "") ?? null,
      kind: path === publicPath ? "public" as const : "protected" as const,
    })),
  };
}

export async function getAdminDashboardData(now = new Date(), db: Prisma.TransactionClient = prisma) {
  const { trendStart, recentStart, previousStart } = getDashboardWindows(now);
  const registeredUsers = { isTestData: false } as const;
  const payableOrders = { isTestData: false, user: registeredUsers, amount: { gt: 0 }, createdAt: { lte: now } } as const;
  const recentEvents = { gte: recentStart, lte: now };
  const [
    users, recentUsers, previousUsers, payableOrderCount, receipts, pendingProofs, pendingRefunds,
    inventory, publishedTools, publishedTopics, fileCounts, signedDownloads, testDownloads, guestWorkflowDownloads, onlineVisits, events, recentPaidOrders,
  ] = await Promise.all([
    db.user.count({ where: { ...registeredUsers, createdAt: { lte: now } } }),
    db.user.count({ where: { ...registeredUsers, createdAt: recentEvents } }),
    db.user.count({ where: { ...registeredUsers, createdAt: { gte: previousStart, lt: recentStart } } }),
    db.order.count({ where: payableOrders }),
    db.order.findMany({
      where: {
        ...payableOrders,
        OR: [
          { paidAt: { not: null } },
          { orderStatus: "paid" },
          { paymentTransaction: { is: { status: { in: ["paid", "refunded"] } } } },
          { paymentProof: { is: { reviewStatus: "approved" } } },
        ],
      },
      select: {
        orderStatus: true, amount: true, paidAt: true,
        paymentTransaction: { select: { status: true, amount: true, paidAt: true, refundedAt: true, refundRecordId: true } },
        paymentProof: { select: { reviewStatus: true, reviewedAt: true } },
        refundRecords: { where: { status: "completed" }, select: { id: true, status: true, amount: true, completedAt: true } },
      },
    }),
    db.paymentProof.count({ where: pendingPaymentReviewWhere }),
    db.orderRefundRecord.count({ where: { status: "pending" } }),
    db.tool.groupBy({ by: ["type", "status"], orderBy: { type: "asc" }, _count: { _all: true } }),
    db.tool.findMany({
      where: { status: "published" },
      select: {
        id: true, name: true, slug: true, englishName: true, type: true,
        _count: { select: { likes: { where: { user: registeredUsers } } } },
      },
      orderBy: { id: "asc" },
    }),
    db.forumPost.findMany({
      where: { status: "approved" },
      select: { id: true, title: true, _count: { select: { likes: { where: { user: registeredUsers } } } } },
    }),
    db.file.findMany({
      where: { downloadCount: { gt: 0 } },
      select: { id: true, toolId: true, primaryFor: { select: { id: true } }, downloadCount: true },
    }),
    db.downloadLog.groupBy({
      by: ["toolId", "fileId"],
      where: { user: registeredUsers, createdAt: { lte: now } },
      _count: { _all: true },
    }),
    db.downloadLog.groupBy({
      by: ["toolId", "fileId"],
      where: { user: { isTestData: true }, createdAt: { lte: now } },
      _count: { _all: true },
    }),
    db.aiWorkflowDownloadEvent.groupBy({
      by: ["toolId", "fileId"],
      where: { userId: null, createdAt: { lte: now } },
      _count: { _all: true },
    }),
    db.toolUsageLog.groupBy({
      by: ["toolId"], where: { user: registeredUsers, createdAt: { lte: now } }, _count: { _all: true },
    }),
    db.analyticsEvent.findMany({
      where: {
        eventName: { in: [...analyticsFunnelSteps, forumTopicViewEvent, ...productDeliveryEvents, "view_site_search_results", "click_site_search_result", "search_ai_news"] },
        createdAt: recentEvents,
        OR: [{ userId: null }, { user: { ...registeredUsers, role: "user" } }],
      },
      select: { eventName: true, path: true, entityType: true, entityId: true, metadata: true, userAgent: true },
    }),
    db.order.groupBy({
      by: ["orderType"],
      where: {
        ...payableOrders, user: { ...registeredUsers, role: "user" },
        orderType: { in: ["vip", "software_download"] }, paidAt: recentEvents,
      },
      _count: { _all: true },
    }),
  ]);

  const finance = summarizeDashboardReceipts(receipts, now);
  const revenueTrend = buildDailyTrendBuckets(trendStart, 7, finance.movements);
  const types = new Map<ToolType, { type: ToolType; total: number; published: number }>();
  for (const row of inventory) {
    const current = types.get(row.type) ?? { type: row.type, total: 0, published: 0 };
    current.total += row._count._all;
    if (row.status === "published") current.published += row._count._all;
    types.set(row.type, current);
  }
  const inventoryByType = Array.from(types.values());
  const { rankedTools, unattributedDownloads } = buildDashboardLeaderboard(publishedTools, fileCounts, [
    ...signedDownloads.map(({ toolId, fileId, _count }) => ({ toolId, fileId, count: _count._all, testCount: 0 })),
    ...testDownloads.map(({ toolId, fileId, _count }) => ({ toolId, fileId, count: 0, testCount: _count._all })),
    ...guestWorkflowDownloads.map(({ toolId, fileId, _count }) => ({ toolId, fileId, count: _count._all, testCount: 0 })),
  ], onlineVisits.map(({ toolId, _count }) => ({ toolId, count: _count._all })));

  const orderIds = [...new Set(events.flatMap((event) => event.entityType === "order" && event.entityId ? [event.entityId] : []))];
  const testOrderIds = new Set(orderIds.length ? (await db.order.findMany({
    where: { id: { in: orderIds }, OR: [{ isTestData: true }, { user: { isTestData: true } }] },
    select: { id: true },
  })).map((order) => order.id) : []);
  const eventCounts = new Map<string, number>();
  const orderEvents = { software_download: 0, vip: 0 };
  let excludedAutomationEvents = 0;
  let noSearchResults = 0;
  let newsQueryCount = 0;
  const deliveryEventSet = new Set<string>(productDeliveryEvents);
  const contentViews: { eventName: string; path: string | null }[] = [];
  for (const event of events) {
    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata : null;
    if (metadata?.isTestData === true || (event.entityType === "order" && event.entityId && testOrderIds.has(event.entityId))) continue;
    if (metadata?.automated === true || hasAutomatedUserAgent(event.userAgent)) {
      excludedAutomationEvents += 1;
      continue;
    }
    if (deliveryEventSet.has(event.eventName) && metadata?.measurementVersion !== productDeliveryMeasurementVersion) continue;
    eventCounts.set(event.eventName, (eventCounts.get(event.eventName) ?? 0) + 1);
    if (event.eventName === "create_order" && (metadata?.orderType === "software_download" || metadata?.orderType === "vip")) {
      orderEvents[metadata.orderType] += 1;
    }
    if (event.eventName === "view_site_search_results" && metadata?.resultCount === 0) noSearchResults += 1;
    if (event.eventName === "search_ai_news" && metadata?.intent === "query") newsQueryCount += 1;
    if (event.eventName === "view_tool" || event.eventName === forumTopicViewEvent) {
      contentViews.push({ eventName: event.eventName, path: event.path });
    }
  }

  return {
    users, recentUsers, previousUsers, pendingProofs, pendingRefunds, inventoryByType, rankedTools, unattributedDownloads,
    totalTools: inventoryByType.reduce((total, row) => total + row.total, 0),
    publishedTools: inventoryByType.reduce((total, row) => total + row.published, 0),
    growthPercent: calculateGrowthPercent(recentUsers, previousUsers),
    payableOrderCount,
    paidOrderCount: finance.paidOrderCount,
    refundedOrderCount: finance.refundedOrderCount,
    orderConversion: calculateRatePercent(finance.paidOrderCount, payableOrderCount),
    refundRate: calculateRatePercent(finance.refundedOrderCount, finance.paidOrderCount),
    netRevenue: finance.netRevenue,
    todayRevenue: revenueTrend.at(-1)?.amount ?? 0,
    contentActivity: { tools: publishedTools, topics: publishedTopics, views: contentViews },
    undatedMovements: finance.undatedMovements,
    revenueTrend,
    operationsEvents: analyticsFunnelSteps.map((eventName) => ({ eventName, count: eventCounts.get(eventName) ?? 0 })),
    acquisition: {
      softwareOrdersRecorded: orderEvents.software_download,
      membershipOrdersRecorded: orderEvents.vip,
      softwareOrdersPaid: recentPaidOrders.find((row) => row.orderType === "software_download")?._count._all ?? 0,
      membershipOrdersPaid: recentPaidOrders.find((row) => row.orderType === "vip")?._count._all ?? 0,
      requests: eventCounts.get("product_download_requested") ?? 0,
      accessGranted: eventCounts.get("product_download_access_granted") ?? 0,
      responses: eventCounts.get("product_download_response_prepared") ?? 0,
      failed: eventCounts.get("product_download_request_failed") ?? 0,
      excludedAutomationEvents,
      siteSearchResults: eventCounts.get("view_site_search_results") ?? 0,
      siteSearchResultClicks: eventCounts.get("click_site_search_result") ?? 0,
      noSearchResults,
      newsQueryCount,
    },
  };
}
