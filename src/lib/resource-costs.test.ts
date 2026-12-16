import { expect, it, vi } from "vitest";
import { getResourceCosts } from "./resource-costs";

const mocks = vi.hoisted(() => ({ file: vi.fn(), query: vi.fn(), orders: vi.fn() }));
vi.mock("node:fs/promises", () => ({ readFile: mocks.file }));
vi.mock("@/lib/db", () => ({ prisma: { $queryRaw: mocks.query, order: { findMany: mocks.orders } } }));

it("keeps Shanghai bucket readings separate from signed-file estimates and refund-adjusted membership receipts", async () => {
  const now = new Date("2026-12-01T00:10:00+08:00");
  mocks.file.mockResolvedValue(JSON.stringify({ updatedAt: now.toISOString(), day: "2026-12-01", todayBytes: 20, monthBytes: 20 }));
  const a = { tool: "a", name: "Model", asset: "sulphur-model", grants: 3, bytes: 60, unknown: 0, vipBytes: 40, vipUnknown: 0, accounts: 1, maxGrants: 3 };
  mocks.query.mockResolvedValue([a, { ...a, asset: "sulphur-encoder", grants: 2, bytes: 90, vipBytes: 0, accounts: 0, maxGrants: 2 }]);
  mocks.orders.mockResolvedValue([{ orderStatus: "activated", amount: 99, paidAt: new Date("2026-11-30T16:00Z"), refundRecords: [{ status: "completed", amount: 10, completedAt: now }] },
    { orderStatus: "activated", amount: 199, paidAt: new Date("2026-11-30T15:59Z"), refundRecords: [] }]);
  const data = await getResourceCosts(now);
  expect(data).toMatchObject({ todayBytes: 20, monthBytes: 20, vipRevenue: 89, vipBytes: 40, stale: false });
  expect(data.files.map(x => x.bytes)).toEqual([90, 60]);
  expect(data.products).toEqual([{ label: "Model", bytes: 150, grants: 5, unknown: 0 }]);
  expect(data.repeats).toEqual([{ label: "Model · #ur-model", accounts: 1, maxGrants: 3 }]);
  expect(mocks.orders).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ orderType: "vip", isTestData: false }) }));
});

it("never reports a previous day or a missing snapshot as zero traffic", async () => {
  mocks.query.mockResolvedValue([]);
  mocks.orders.mockResolvedValue([]);
  mocks.file.mockResolvedValueOnce(JSON.stringify({ day: "2026-12-01", updatedAt: "2026-12-01T00:00Z", todayBytes: 20, monthBytes: 20 })).mockRejectedValueOnce(new Error());
  for (let n = 0; n < 2; n++) {
    expect(await getResourceCosts(new Date("2026-12-01T16:01Z"))).toMatchObject({ day: "2026-12-02", stale: true, todayBytes: null, monthBytes: null });
  }
});
