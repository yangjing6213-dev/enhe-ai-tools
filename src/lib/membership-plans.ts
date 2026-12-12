export type MembershipTier = "advanced" | "super" | "ultimate";

export const membershipPlans = [
  { id: "enhe-member-advanced-v1", tier: "advanced", name: "高级会员", englishName: "Advanced", amount: 99, days: 30, rank: 1 },
  { id: "enhe-member-super-v1", tier: "super", name: "超级会员", englishName: "Super", amount: 199, days: 90, rank: 2 },
  { id: "enhe-member-ultimate-v1", tier: "ultimate", name: "至尊会员", englishName: "Ultimate", amount: 299, days: 0, rank: 3 },
] as const;

export function getMembershipPlan(planId: string | null | undefined) {
  return membershipPlans.find(plan => plan.id === planId);
}

export const membershipCrownImages: Record<MembershipTier, string> = {
  advanced: "/images/membership/crown-copper.webp",
  super: "/images/membership/crown-silver.webp",
  ultimate: "/images/membership/crown-gold.webp",
};

export const membershipCrownDetailImages: Record<MembershipTier, string> = {
  advanced: "/images/membership/crown-copper-detail.webp",
  super: "/images/membership/crown-silver-detail.webp",
  ultimate: "/images/membership/crown-gold-detail.webp",
};

export const memberDownloadProductTypes = ["software", "ai_model", "ai_workflow", "comfyui_workflow"] as const;

export function supportsMemberDownloads(type: string) {
  return memberDownloadProductTypes.some((supported) => supported === type);
}

export function getMemberDownloadDecision(isMemberOnly: boolean, hasMembership: boolean, hasPurchase: boolean) {
  if (!isMemberOnly) return "standard";
  return hasMembership || hasPurchase ? "allowed" : "membership-required";
}

export function buildMembershipPeriod(now: Date, days: number, previousEnd: Date | null) {
  if (days === 0) return { startTime: now, endTime: null, isLifetime: true };
  const startTime = previousEnd && previousEnd > now ? previousEnd : now;
  const endTime = new Date(startTime.getTime() + days * 24 * 60 * 60 * 1000);
  return { startTime, endTime, isLifetime: false };
}

type MembershipPeriod = {
  planId: string | null;
  status: string;
  startTime: Date;
  endTime: Date | null;
  isLifetime: boolean;
};

export function selectActiveMembership<T extends MembershipPeriod>(periods: T[], now: Date): T | null {
  return periods
    .filter(period => period.status === "active" && period.startTime <= now &&
      (period.isLifetime || (period.endTime !== null && period.endTime > now)))
    .sort((a, b) => (getMembershipPlan(b.planId)?.rank ?? 0) - (getMembershipPlan(a.planId)?.rank ?? 0) ||
      Number(b.isLifetime) - Number(a.isLifetime) ||
      (b.endTime?.getTime() ?? 0) - (a.endTime?.getTime() ?? 0))[0] ?? null;
}
