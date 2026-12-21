import React from "react";
import { Prisma } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { membershipPlans } from "@/lib/membership-plans";
import { resolveSafeReturnPath } from "@/lib/safe-return-path";
import { MembershipPageShell } from "./page-shell";

const mocks = vi.hoisted(() => ({ user: vi.fn(), offers: vi.fn(), setting: vi.fn(), order: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/csrf", () => ({ getOrCreateCsrfToken: async () => "test-csrf" }));
vi.mock("@/lib/membership", () => ({ getActiveMembership: async () => null }));
vi.mock("@/app/membership/actions", () => ({ createMembershipOrderAction: mocks.order }));
vi.mock("@/lib/db", () => ({
  prisma: {
    vipPlan: { findMany: mocks.offers },
    siteSetting: { findUnique: mocks.setting },
    tool: { findMany: async () => [
      { id: "product-1", name: "示例", englishName: "Sample", slug: "sample", type: "software", downloadFileId: "test" },
      { id: "ineligible", name: "无文件", slug: "empty", type: "software", downloadFileId: null },
    ] },
  },
}));
vi.mock("@/components/public-site-chrome", () => ({
  PublicSiteChrome: ({ languageHrefs, children }: React.PropsWithChildren<{ languageHrefs: Record<string, string> }>) =>
    <div data-en={languageHrefs.en} data-zh={languageHrefs.zh}>{children}</div>,
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/membership_test");
  mocks.user.mockResolvedValue(null);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-30T00:00:00Z"));
  mocks.setting.mockResolvedValue(null);
  mocks.offers.mockResolvedValue(membershipPlans.map(plan => ({
    id: plan.id, durationDays: plan.days, price: new Prisma.Decimal(plan.amount),
  })));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("membership plan navigation", () => {
  it.each(["zh", "en"] as const)("renders the same %s price for the plan and payment dialog", async locale => {
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    mocks.user.mockResolvedValue({ id: "test-user" });
    mocks.offers.mockResolvedValue(membershipPlans.map(plan => ({
      id: plan.id, durationDays: plan.days, price: new Prisma.Decimal(plan.amount + 5.5),
    })));
    const active = renderToStaticMarkup(await MembershipPageShell({ locale }));
    expect(active).toContain('name="expectedAmount" value="104.5"');
    expect(active).toContain('name="expectedAmount" value="99"');
    expect(active).toContain(locale === "en" ? "Limited offer" : "限时特惠");
    mocks.setting.mockResolvedValue({ value: "false" });
    const disabled = renderToStaticMarkup(await MembershipPageShell({ locale }));
    expect(disabled).toContain('name="expectedAmount" value="304.5"');
    expect(disabled).not.toContain('name="expectedAmount" value="99"');
  });

  it.each(["zh", "en"] as const)("returns from sign-in to each exact %s plan and its eligible product", async locale => {
    const prefix = locale === "en" ? "/en" : "";
    const guest = renderToStaticMarkup(await MembershipPageShell({ locale, product: "product-1" }));
    mocks.user.mockResolvedValue({ id: "test-user" });
    for (const { id, amount } of membershipPlans) {
      const suffix = `/membership?plan=${id}&product=product-1#${id}`;
      const path = prefix + suffix;
      expect(guest).toContain(`href="${prefix}/login?returnTo=${encodeURIComponent(path)}"`);
      expect(resolveSafeReturnPath(path, "/user")).toBe(path);
      const html = renderToStaticMarkup(await MembershipPageShell({ locale, plan: id, product: "product-1" }));
      expect(html).toContain(`data-en="/en${suffix.replace("&", "&amp;")}"`);
      expect(html).toContain(`data-zh="${suffix.replace("&", "&amp;")}"`);
      const selected = html.match(/<article[^>]*aria-current="true"[^>]*>[\s\S]*?<\/article>/g) ?? [];
      expect(selected).toHaveLength(1);
      expect(selected[0]).toContain(`id="${id}"`);
      expect(selected[0]).toMatch(/<article[^>]*tabindex="-1"/i);
      expect(selected[0]).toContain(locale === "en" ? "Selected" : "已选");
      expect(selected[0]).toContain(`¥${amount}`);
      expect(selected[0]).toContain(`name="planId" value="${id}"`);
      expect(selected[0]).not.toMatch(/<dialog[^>]*\bopen\b/);
    }
    expect(mocks.order).not.toHaveBeenCalled();
  });

  it("does not propagate arbitrary plans, missing deliveries or untrusted URLs", async () => {
    const html = renderToStaticMarkup(await MembershipPageShell({ locale: "zh", product: "ineligible", plan: "//elsewhere.invalid" }));
    expect(html).not.toMatch(/ineligible|elsewhere|aria-current="true"|<article[^>]*tabindex="-1"/i);
    expect(html).toContain('data-en="/en/membership"');
    expect(html).toContain('data-zh="/membership"');
  });
});
