import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { summarizeDashboardReceipts } from "@/lib/admin-dashboard";
import { shanghaiDay, type CosEgressSnapshot } from "@/lib/cos-egress";
import { prisma } from "@/lib/db";

type Estimate = { label: string; bytes: number; grants: number; unknown: number };
type GrantTotal = Omit<Estimate, "label"> & {
  tool: string; name: string; asset: string; accounts: number; maxGrants: number;
  vipBytes: number; vipUnknown: number;
};

async function readSnapshot(day: string, now: number) {
  try {
    const data: CosEgressSnapshot = JSON.parse(await readFile(join(process.cwd(), "runtime/cos-egress.json"), "utf8"));
    const age = now - Date.parse(data.updatedAt);
    if (day === data.day && age >= 0 && [data.todayBytes, data.monthBytes].every(x => x === null || (Number.isFinite(x) && x >= 0))) {
      return { day, updatedAt: data.updatedAt, todayBytes: data.todayBytes, monthBytes: data.monthBytes, stale: age > 30 * 60_000 };
    }
  } catch {
    // Never block the rest of the dashboard or query the cloud API from a page request.
  }
  return { day, updatedAt: null, todayBytes: null, monthBytes: null, stale: true };
}

export async function getResourceCosts(now = new Date()) {
  const day = shanghaiDay(now.getTime());
  const start = new Date(day.slice(0, 7) + "-01T00:00:00+08:00");
  const range = { gte: start, lte: now };
  const [snapshot, rows, orders] = await Promise.all([
    readSnapshot(day, now.getTime()),
    // Aggregate in the database. Never return account IDs, file paths or signed URLs.
    prisma.$queryRaw<GrantTotal[]>`
      WITH daily AS (
        SELECT e.entity_id AS tool, e.metadata->>'cosAsset' AS asset, e.user_id,
          ((e.created_at + interval '8 hours')::date) AS day,
          count(*) AS grants, count(*) FILTER (WHERE e.metadata->>'sizeBytes' IS NULL) AS unknown,
          sum((e.metadata->>'sizeBytes')::bigint) AS bytes,
          sum((e.metadata->>'sizeBytes')::bigint) FILTER (WHERE e.metadata->>'memberGrant' = 'true') AS vip_bytes,
          count(*) FILTER (WHERE e.metadata->>'memberGrant' = 'true' AND e.metadata->>'sizeBytes' IS NULL) AS vip_unknown
        FROM analytics_events e LEFT JOIN users u ON u.id = e.user_id
        WHERE ((e.event_name = 'product_download_response_prepared' AND e.path = '/api/tools/[id]/download')
          OR e.event_name = 'workflow_cos_grant')
          AND e.entity_type = 'tool' AND e.metadata->>'cosAsset' IS NOT NULL
          AND e.created_at BETWEEN ${start} AND ${now} AND u.is_test_data IS NOT TRUE
        GROUP BY 1, 2, 3, 4
      )
      SELECT d.tool, t.name, d.asset, sum(d.grants)::int AS grants, sum(d.unknown)::int AS unknown,
        coalesce(sum(d.bytes),0)::float8 AS bytes, coalesce(sum(d.vip_bytes),0)::float8 AS "vipBytes",
        sum(d.vip_unknown)::int AS "vipUnknown",
        (count(DISTINCT d.user_id) FILTER (WHERE d.grants >= 3))::int AS accounts,
        (max(d.grants) FILTER (WHERE d.user_id IS NOT NULL))::int AS "maxGrants"
      FROM daily d JOIN tools t ON t.id = d.tool GROUP BY 1, 2, 3
    `,
    prisma.order.findMany({
      where: {
        orderType: "vip", isTestData: false, user: { isTestData: false }, amount: { gt: 0 },
        OR: [
          { paidAt: range }, { paymentTransaction: { is: { paidAt: range } } },
          { paymentProof: { is: { reviewedAt: range, reviewStatus: "approved" } } },
          { refundRecords: { some: { status: "completed", completedAt: range } } },
          { paymentTransaction: { is: { refundedAt: range } } },
        ],
      },
      select: {
        orderStatus: true, amount: true, paidAt: true,
        paymentTransaction: { select: { status: true, amount: true, paidAt: true, refundedAt: true, refundRecordId: true } },
        paymentProof: { select: { reviewStatus: true, reviewedAt: true } },
        refundRecords: { where: { status: "completed" }, select: { id: true, status: true, amount: true, completedAt: true } },
      },
    }),
  ]);
  const vipRevenue = summarizeDashboardReceipts(orders, now).movements
    .reduce((total, item) => total + (item.date >= start ? Math.round(item.amount * 100) : 0), 0) / 100;
  const files: Estimate[] = [];
  const products = new Map<string, Estimate>();
  const repeats: Array<{ label: string; accounts: number; maxGrants: number }> = [];
  let vipBytes = 0;
  let vipUnknown = 0;
  for (const row of rows) {
    const label = row.name + " · #" + row.asset.slice(-8);
    files.push({ label, bytes: row.bytes, grants: row.grants, unknown: row.unknown });
    const product = products.get(row.tool) ?? { label: row.name, bytes: 0, grants: 0, unknown: 0 };
    product.grants += row.grants;
    product.bytes += row.bytes;
    product.unknown += row.unknown;
    products.set(row.tool, product);
    vipBytes += row.vipBytes;
    vipUnknown += row.vipUnknown;
    if (row.accounts) repeats.push({ label, accounts: row.accounts, maxGrants: row.maxGrants });
  }
  const ranked = (a: Estimate, b: Estimate) => b.bytes - a.bytes || b.grants - a.grants || a.label.localeCompare(b.label);
  return {
    ...snapshot, vipRevenue, vipBytes, vipUnknown, pricePerGB: 0.5,
    files: files.sort(ranked), products: Array.from(products.values()).sort(ranked),
    repeats: repeats.sort((a, b) => b.maxGrants - a.maxGrants),
  };
}
