import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { canAdvertiseMembershipOffer } from "@/lib/home-membership-offer";
import { membershipOffer } from "@/lib/membership-pricing";
import { HomeMembershipOffer } from "./home-membership-offer";

const mocks = vi.hoisted(() => ({ plan: vi.fn(), setting: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: { vipPlan: { findUnique: mocks.plan }, siteSetting: { findUnique: mocks.setting } },
}));
Object.assign(globalThis, { React });

describe("home membership campaign", () => {
  it("runs only during the window with an available lifetime plan at the advertised price", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://127.0.0.1/enhe_membership_test");
    try {
      const now = membershipOffer.start;
      expect(await canAdvertiseMembershipOffer(now - 1)).toBe(false);
      expect(await canAdvertiseMembershipOffer(membershipOffer.end)).toBe(false);
      expect(mocks.plan).not.toHaveBeenCalled();
      const plan = { durationDays: 0, price: 299, status: "active" };
      mocks.setting.mockResolvedValue(null);
      for (const data of [null, { ...plan, status: "disabled" }, { ...plan, price: 88 }, { ...plan, durationDays: 7 }]) {
        mocks.plan.mockResolvedValue(data);
        expect(await canAdvertiseMembershipOffer(now)).toBe(false);
      }
      mocks.plan.mockResolvedValue(plan);
      expect(await canAdvertiseMembershipOffer(now)).toBe(true);
      mocks.setting.mockResolvedValue({ value: "false" });
      expect(await canAdvertiseMembershipOffer(now)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each(["zh", "en"] as const)("renders a single %s ticket, close action, pendant and localized subscription link", locale => {
    const html = renderToStaticMarkup(<HomeMembershipOffer locale={locale} />);
    expect(html.match(/<dialog\b/g)).toHaveLength(1);
    expect(html.match(/<a\b/g)).toHaveLength(1);
    expect(html).toContain(locale === "en" ? 'href="/en/membership"' : 'href="/membership"');
    expect(html).toContain("99");
    expect(html).toContain(membershipOffer.dates);
    const tier = locale === "en" ? "Lifetime Ultimate" : "永久至尊会员";
    const benefit = locale === "en" ? "Unlimited downloads of member‑only resources" : "会员专享资源无限下载";
    expect(html).toContain(`<b>${tier}</b><small>${benefit}</small>`);
    expect(html).toContain(locale === "en" ? "Close offer" : "关闭特惠");
    expect(html).toContain(locale === "en" ? "Subscribe" : "点击订阅");
    expect(html).toContain(locale === "en" ? "View offer" : "查看限时特惠");
  });
});
