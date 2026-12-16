import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import ResourceCostsPage from "./page";

Object.assign(globalThis, { React });
const mocks = vi.hoisted(() => ({ auth: vi.fn(), read: vi.fn(), locale: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.auth }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: mocks.locale }));
vi.mock("@/lib/resource-costs", () => ({ getResourceCosts: mocks.read }));

const gb = 1024 ** 3;
const sample = {
  day: "2026-12-16", updatedAt: "2026-12-16T01:10:00Z", stale: false,
  todayBytes: 40 * gb, monthBytes: 234 * gb, pricePerGB: 0.5,
  vipRevenue: 99, vipBytes: 12 * gb, vipUnknown: 1,
  files: [{ label: "Bundle", grants: 3, bytes: 21 * gb, unknown: 0 }],
  products: [{ label: "Example", grants: 7, bytes: 31 * gb, unknown: 2 }],
  repeats: [{ label: "Popular", accounts: 2, maxGrants: 4 }],
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.locale.mockResolvedValue("zh");
  mocks.read.mockResolvedValue(sample);
});

it("does not read cost or revenue records before verifying admin access", async () => {
  mocks.auth.mockRejectedValueOnce(new Error("forbidden"));
  await expect(ResourceCostsPage()).rejects.toThrow("forbidden");
  expect(mocks.read).not.toHaveBeenCalled();
});

it("distinguishes bucket traffic, signed link estimates, repeat signals and revenue", async () => {
  const html = renderToStaticMarkup(await ResourceCostsPage());
  for (const value of ["资源成本", "09:10", "40.00 GB", "CNY 20.00", "CNY 117.00", "已达提醒阈值",
    "CNY 99.00", "CNY 6.00", "Bundle", "Example", "2 次缺少文件大小", "Popular", "单日最多 4 次"]) {
    expect(html).toContain(value);
  }
});

it("shows a separate urgent level and flags stale data in English", async () => {
  mocks.locale.mockResolvedValue("en");
  mocks.read.mockResolvedValue({ ...sample, todayBytes: 100 * gb, stale: true });
  const html = renderToStaticMarkup(await ResourceCostsPage());
  expect(html).toContain("Urgent threshold reached");
  expect(html).toContain("Monitoring data delayed");
  expect(html).toContain("CNY 50.00");
});

it("does not present missing readings as zero or trigger a misleading alert", async () => {
  mocks.read.mockResolvedValue({ ...sample, updatedAt: null, todayBytes: null, monthBytes: null,
    files: [], products: [], repeats: [] });
  const html = renderToStaticMarkup(await ResourceCostsPage());
  expect(html).toContain("暂无监控数据");
  expect(html).toContain("暂无签发记录");
  expect(html).not.toMatch(/已达提醒阈值|已达紧急阈值|0\.00 GB|Invalid Date/);
});

it("keeps measured zero distinct from grants without sizes", async () => {
  mocks.read.mockResolvedValue({ ...sample, todayBytes: 0, monthBytes: null, vipBytes: 0,
    files: [{ label: "Unmeasured", grants: 4, bytes: 0, unknown: 4 }] });
  const html = renderToStaticMarkup(await ResourceCostsPage());
  expect(html).toContain("暂无监控数据");
  expect(html).toContain("4 次缺少文件大小");
  expect(html.match(/CNY 0\.00/g)).toHaveLength(1);
  expect(html.match(/0\.00 GB/g)).toHaveLength(1);
});
