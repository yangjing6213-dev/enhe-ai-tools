import type { ToolType } from "@prisma/client";
import { forumTopicViewEvent, normalizeAnalyticsPublicPath } from "@/lib/analytics-client";
import type { Locale } from "@/lib/dictionaries";
import { buildCanonicalToolPath, getCanonicalToolBasePath, getCanonicalToolSlug } from "@/lib/public-slugs";
import { buildLocalePath } from "@/lib/seo";

export type PopularToolInput = {
  name: string;
  downloadCount: number;
  usageCount: number;
};

export type RankedPopularTool = PopularToolInput & {
  score: number;
};

export function calculateGrowthPercent(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function formatDashboardAmount(value: string | number | null | undefined) {
  return `CNY ${Number(value ?? 0).toFixed(2)}`;
}

export function calculateRatePercent(part: number, total: number) {
  if (total <= 0) return null;
  return Math.round((part / total) * 10_000) / 100;
}

export type DailyTrendInput = {
  date: Date;
  amount: number;
  count: number;
};

export type DailyTrendBucket = {
  date: string;
  amount: number;
  count: number;
};

const dayMs = 24 * 60 * 60 * 1000;
const beijingOffsetMs = 8 * 60 * 60 * 1000;

export function getDashboardWindows(now: Date) {
  const time = now.getTime();
  const today = Math.floor((time + beijingOffsetMs) / dayMs) * dayMs - beijingOffsetMs;
  return {
    trendStart: new Date(today - 6 * dayMs),
    recentStart: new Date(time - 7 * dayMs),
    previousStart: new Date(time - 14 * dayMs),
  };
}

function toDateKey(date: Date) {
  return new Date(date.getTime() + beijingOffsetMs).toISOString().slice(0, 10);
}

export function buildDailyTrendBuckets(startDate: Date, days: number, rows: DailyTrendInput[]): DailyTrendBucket[] {
  const byDate = new Map<string, DailyTrendBucket>();
  for (const row of rows) {
    const key = toDateKey(row.date);
    const current = byDate.get(key) ?? { date: key, amount: 0, count: 0 };
    current.amount = Math.round((current.amount + row.amount) * 100) / 100;
    current.count += row.count;
    byDate.set(key, current);
  }

  return Array.from({ length: Math.max(0, days) }, (_, index) => {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + index);
    const key = toDateKey(date);
    return byDate.get(key) ?? { date: key, amount: 0, count: 0 };
  });
}

export function rankPopularTools<T extends PopularToolInput>(tools: T[]): (T & RankedPopularTool)[] {
  return tools
    .map((tool) => ({
      ...tool,
      score: tool.downloadCount + tool.usageCount
    }))
    .sort((left, right) => right.score - left.score || right.downloadCount - left.downloadCount || left.name.localeCompare(right.name));
}

type DashboardAmount = number | string | { toString(): string };

type DashboardReceipt = {
  orderStatus: string;
  amount: DashboardAmount;
  paidAt: Date | null;
  paymentTransaction: {
    status: string;
    amount: DashboardAmount;
    paidAt: Date | null;
    refundedAt: Date | null;
    refundRecordId: string | null;
  } | null;
  paymentProof: { reviewStatus: string; reviewedAt: Date | null } | null;
  refundRecords: { id: string; status: string; amount: DashboardAmount; completedAt: Date | null }[];
};

export function summarizeDashboardReceipts(orders: DashboardReceipt[], now: Date) {
  let netCents = 0;
  let paidOrderCount = 0;
  let refundedOrderCount = 0;
  let undatedMovements = 0;
  const movements: DailyTrendInput[] = [];

  function record(date: Date | null, amountCents: number) {
    netCents += amountCents;
    if (date) movements.push({ date, amount: amountCents / 100, count: 1 });
    else undatedMovements += 1;
  }

  for (const order of orders) {
    const tx = order.paymentTransaction;
    const confirmed = tx?.status === "paid" || tx?.status === "refunded" ? tx : null;
    const approvedProof = order.paymentProof?.reviewStatus === "approved" ? order.paymentProof : null;
    if (!confirmed && !order.paidAt && !approvedProof && order.orderStatus !== "paid") continue;

    const paidAt = confirmed?.paidAt ?? order.paidAt ?? approvedProof?.reviewedAt ?? null;
    const paidCents = Math.round(Number(confirmed?.amount ?? order.amount) * 100);
    if (paidCents <= 0 || (paidAt && paidAt > now)) continue;
    paidOrderCount += 1;
    record(paidAt, paidCents);

    let refunded = false;
    for (const refund of order.refundRecords) {
      if (refund.status !== "completed") continue;
      const providerRefundAt = confirmed?.status === "refunded" && confirmed.refundRecordId === refund.id
        ? confirmed.refundedAt
        : null;
      const refundedAt = refund.completedAt ?? providerRefundAt;
      const refundCents = Math.round(Number(refund.amount) * 100);
      if (refundCents <= 0 || (refundedAt && refundedAt > now)) continue;
      record(refundedAt, -refundCents);
      refunded = true;
    }
    if (refunded) refundedOrderCount += 1;
  }

  return { paidOrderCount, refundedOrderCount, netRevenue: netCents / 100, undatedMovements, movements };
}

type DownloadFileCount = {
  id: string;
  toolId: string | null;
  primaryFor: { id: string } | null;
  downloadCount: number;
};

type DownloadRequestCount = { toolId: string; fileId: string; count: number; testCount: number };

export function buildDashboardLeaderboard<T extends { id: string; name: string }>(
  tools: T[],
  files: DownloadFileCount[],
  requests: DownloadRequestCount[],
  onlineVisits: { toolId: string; count: number }[],
) {
  const filesAndRequests = new Map<string, { counter: number; tools: Map<string, { count: number; testCount: number }> }>();
  function forFile(id: string) {
    let record = filesAndRequests.get(id);
    if (!record) {
      record = { counter: 0, tools: new Map() };
      filesAndRequests.set(id, record);
    }
    return record;
  }

  for (const file of files) {
    const entry = forFile(file.id);
    entry.counter = file.downloadCount;
    for (const toolId of [file.toolId, file.primaryFor?.id]) {
      if (toolId) entry.tools.set(toolId, { count: 0, testCount: 0 });
    }
  }
  for (const request of requests) {
    const entry = forFile(request.fileId);
    const saved = entry.tools.get(request.toolId) ?? { count: 0, testCount: 0 };
    saved.count += request.count;
    saved.testCount += request.testCount;
    entry.tools.set(request.toolId, saved);
  }

  const downloadsByTool = new Map<string, number>();
  let unattributedDownloads = 0;
  for (const file of filesAndRequests.values()) {
    // File counters overlap the request logs. Only assign the excess when the file has a single tool.
    const loggedRequests = Array.from(file.tools.values()).reduce((sum, row) => sum + row.count + row.testCount, 0);
    const counterOnly = Math.max(0, file.counter - loggedRequests);
    if (file.tools.size !== 1) unattributedDownloads += counterOnly;
    for (const [toolId, row] of file.tools) {
      const count = row.count + (file.tools.size === 1 ? counterOnly : 0);
      downloadsByTool.set(toolId, (downloadsByTool.get(toolId) ?? 0) + count);
    }
  }

  const visitsByTool = new Map(onlineVisits.map((row) => [row.toolId, row.count]));
  const rankedTools = rankPopularTools(tools.map((tool) => ({
    ...tool,
    downloadCount: downloadsByTool.get(tool.id) ?? 0,
    usageCount: visitsByTool.get(tool.id) ?? 0,
  })).filter((tool) => tool.downloadCount + tool.usageCount > 0)).slice(0, 5);

  return { rankedTools, unattributedDownloads };
}

type ContentActivityItem = {
  name: string;
  href: string;
  views: number;
  likes: number;
};

type ContentActivitySource = {
  tools: readonly {
    type: ToolType;
    slug: string;
    name: string;
    englishName?: string | null;
    _count: { likes: number };
  }[];
  topics: readonly { id: string; title: string; _count: { likes: number } }[];
  views: readonly { eventName: string; path: string | null }[];
};

export function buildContentActivity(
  { tools, topics, views }: ContentActivitySource,
  locale: Locale,
  sort: "views" | "likes",
) {
  const activity: Record<"tools" | "topics" | "models", ContentActivityItem[]> = {
    tools: [],
    topics: [],
    models: [],
  };
  const viewsByPath = new Map<string, ContentActivityItem | null>();

  function addViewPaths(eventName: string, paths: string[], item: ContentActivityItem) {
    for (const path of new Set(paths.map(normalizeAnalyticsPublicPath))) {
      const key = `${eventName} ${path}`;
      // A shared legacy path does not identify a single product.
      viewsByPath.set(key, viewsByPath.has(key) ? null : item);
    }
  }

  for (const tool of tools) {
    const href = buildCanonicalToolPath(tool, locale);
    const item = {
      name: locale === "en" ? tool.englishName?.trim() || tool.name : tool.name,
      href,
      likes: tool._count.likes,
      views: 0,
    };
    activity[tool.type === "ai_model" ? "models" : "tools"].push(item);

    const canonicalSlug = getCanonicalToolSlug(tool);
    const originalSlug = encodeURIComponent(tool.slug);
    const paths = [
      href,
      `${getCanonicalToolBasePath(tool)}/${originalSlug}`,
      `/tools/${canonicalSlug}`,
      `/tools/${originalSlug}`,
    ];
    if (tool.type === "online") paths.push(`/online-tools/${canonicalSlug}`, `/online-tools/${originalSlug}`);
    addViewPaths("view_tool", paths, item);
  }

  for (const topic of topics) {
    const path = `/forum/${encodeURIComponent(topic.id)}`;
    const item = { name: topic.title, href: buildLocalePath(path, locale), views: 0, likes: topic._count.likes };
    activity.topics.push(item);
    addViewPaths(forumTopicViewEvent, [path], item);
  }

  for (const event of views) {
    if (!event.path) continue;
    const item = viewsByPath.get(`${event.eventName} ${normalizeAnalyticsPublicPath(event.path)}`);
    if (item) item.views += 1;
  }

  const tieBreaker = sort === "views" ? "likes" : "views";
  for (const group of ["tools", "topics", "models"] as const) {
    activity[group] = activity[group]
      .filter((item) => item.views > 0 || item.likes > 0)
      .sort((a, b) =>
        b[sort] - a[sort] || b[tieBreaker] - a[tieBreaker] || a.name.localeCompare(b.name, locale) || a.href.localeCompare(b.href)
      )
      .slice(0, 5);
  }
  return activity;
}
