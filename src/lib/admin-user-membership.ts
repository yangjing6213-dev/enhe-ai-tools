import type { Prisma, UserRole } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { activeMembershipWhere } from "@/lib/membership";
import { getMembershipPlan, selectActiveMembership } from "@/lib/membership-plans";

export function adminUserMemberships(now: Date) {
  return {
    where: activeMembershipWhere(now),
    select: { planId: true, vipType: true, status: true, startTime: true, endTime: true, isLifetime: true },
  } as const;
}

type UserIdentity = {
  role: UserRole;
  memberships: Prisma.MembershipGetPayload<ReturnType<typeof adminUserMemberships>>[];
};

export function adminUserBadges(user: UserIdentity, now: Date, locale: Locale) {
  const membership = selectActiveMembership(user.memberships, now);
  const badges: string[] = [];
  if (user.role === "admin") badges.push(locale === "en" ? "Admin" : "管理员");
  if (membership) {
    const plan = getMembershipPlan(membership.planId);
    badges.push(plan ? (locale === "en" ? plan.englishName : plan.name) : membership.vipType.trim() || "VIP");
  }
  return badges.length ? badges : [locale === "en" ? "User" : "普通用户"];
}
