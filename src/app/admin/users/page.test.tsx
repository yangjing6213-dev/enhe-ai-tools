import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { membershipPlans } from "@/lib/membership-plans";
import AdminUsersPage from "./page";
import AdminUserDetailPage from "./[id]/page";

const db = vi.hoisted(() => ({ findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() }));
const locale = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { user: db } }));
vi.mock("@/lib/i18n", () => ({ getCurrentLocale: locale }));
vi.mock("@/app/admin/actions", () => ({
  updateUserAdminAction: vi.fn(), deleteUserAdminAction: vi.fn(), resetUserPasswordAction: vi.fn(),
}));
vi.mock("@/components/hold-delete-form", () => ({ HoldDeleteForm: () => null }));

const now = new Date("2026-12-31T10:00:00Z");
const period = {
  planId: membershipPlans[0].id, vipType: "高级会员", status: "active",
  startTime: now, endTime: new Date(now.getTime() + 60_000), isLifetime: false,
};
const user = {
  id: "sample", nickname: "Sample", role: "user", status: "active", createdAt: now,
  memberships: [period], _count: { orders: 1, comments: 0, downloadLogs: 0, toolUsageLogs: 0, memberships: 1 },
};
const list = async () => renderToStaticMarkup(await AdminUsersPage({ searchParams: Promise.resolve({}) }));
const badges = (html: string) => Array.from(html.matchAll(/class="enhe-admin-user-badge">([^<]+)</g), m => m[1]);

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.useFakeTimers().setSystemTime(now);
  locale.mockResolvedValue("zh");
  db.count.mockResolvedValue(1);
  db.findMany.mockResolvedValue([user]);
  db.findUnique.mockResolvedValue(user);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("shows the active tier on both pages without changing the editable permission role", async () => {
  expect(badges(await list())).toEqual(["高级会员"]);
  const detail = renderToStaticMarkup(await AdminUserDetailPage({
    params: Promise.resolve({ id: user.id }), searchParams: Promise.resolve({}),
  }));
  expect(detail).toContain(">高级会员 · 启用<");
  expect(detail).toMatch(/<option value="user" selected=""/);
  expect(detail).not.toMatch(/<option value="admin" selected=""/);
  expect(db.findMany).toHaveBeenCalledTimes(1);
  const query = db.findMany.mock.calls[0][0];
  const detailQuery = db.findUnique.mock.calls[0][0];
  const memberships = (query.select ?? query.include).memberships;
  expect(memberships).toMatchObject({ where: { status: "active", startTime: { lte: now } } });
  expect((detailQuery.select ?? detailQuery.include).memberships).toEqual(memberships);
});

it("keeps the admin badge, picks the highest current tier, and localizes legacy and standard accounts", async () => {
  locale.mockResolvedValue("en");
  db.findMany.mockResolvedValue([
    { ...user, role: "admin", memberships: [period, { ...period, planId: membershipPlans[2].id, isLifetime: true, endTime: null }] },
    { ...user, id: "super", memberships: [{ ...period, planId: membershipPlans[1].id }] },
    { ...user, id: "legacy", memberships: [{ ...period, planId: null, vipType: "Legacy VIP" }] },
    { ...user, id: "member" },
    { ...user, id: "free", memberships: [] },
  ]);
  expect(badges(await list())).toEqual(["Admin", "Ultimate", "Super", "Legacy VIP", "Advanced", "User"]);
});

it("does not show expired, cancelled, or future periods as current", async () => {
  db.findMany.mockResolvedValue([{ ...user, memberships: [
    { ...period, endTime: now }, { ...period, status: "cancelled" }, { ...period, startTime: period.endTime },
  ] }]);
  expect(badges(await list())).toEqual(["普通用户"]);
});
