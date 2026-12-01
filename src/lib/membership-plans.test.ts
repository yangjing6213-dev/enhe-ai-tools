import { describe, expect, it } from "vitest";
import {
  membershipPlans, getMembershipPlan, getMemberDownloadDecision, buildMembershipPeriod, selectActiveMembership,
} from "./membership-plans";

describe("ENHE membership rules", () => {
  it("publishes only the three approved plans with server-defined prices and terms", () => {
    expect(membershipPlans.map(({ name, amount, days, tier }) => [name, amount, days, tier])).toEqual([
      ["高级会员", 99, 30, "advanced"],
      ["超级会员", 199, 90, "super"],
      ["至尊会员", 299, 0, "ultimate"],
    ]);
    expect(getMembershipPlan("old-lifetime-plan")).toBeUndefined();
    expect(getMembershipPlan(membershipPlans[1].id)?.tier).toBe("super");
  });

  it("gates delivery while retaining pre-existing purchases and leaves other products unchanged", () => {
    expect(getMemberDownloadDecision(true, false, false)).toBe("membership-required");
    expect(getMemberDownloadDecision(true, false, true)).toBe("allowed");
    expect(getMemberDownloadDecision(true, true, false)).toBe("allowed");
    expect(getMemberDownloadDecision(false, false, false)).toBe("standard");
  });

  it("starts a new grant now, renews the same tier from its term end, and supports permanent access", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const currentEnd = new Date("2026-12-15T00:00:00Z");
    expect(buildMembershipPeriod(now, 30, currentEnd)).toEqual({
      startTime: currentEnd, endTime: new Date("2027-01-14T00:00:00Z"), isLifetime: false,
    });
    expect(buildMembershipPeriod(now, 0, null)).toEqual({ startTime: now, endTime: null, isLifetime: true });
  });

  it("uses the highest started tier and excludes the exact expiry instant", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const advanced = { planId: membershipPlans[0].id, status: "active", startTime: new Date(0), endTime: new Date(now.getTime() + 1), isLifetime: false };
    const pendingSuper = { ...advanced, planId: membershipPlans[1].id, startTime: new Date(now.getTime() + 1) };
    const expiredUltimate = { ...advanced, planId: membershipPlans[2].id, endTime: now };
    expect(selectActiveMembership([pendingSuper, expiredUltimate, advanced], now)).toBe(advanced);
    const superPlan = { ...pendingSuper, startTime: now };
    expect(selectActiveMembership([advanced, superPlan], now)).toBe(superPlan);
    expect(selectActiveMembership([{ ...advanced, status: "cancelled" }], now)).toBeNull();
  });
});
