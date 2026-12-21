import { prisma } from "./db";
import { membershipPlans } from "./membership-plans";
import { getMembershipQuote, membershipOffer, readMembershipOfferEnabled } from "./membership-pricing";

export async function canAdvertiseMembershipOffer(now: number) {
  if (!process.env.DATABASE_URL?.trim() || now < membershipOffer.start || now >= membershipOffer.end) return false;
  const plan = membershipPlans.find(item => item.tier === "ultimate")!;
  try {
    const [entry, enabled] = await Promise.all([
      prisma.vipPlan.findUnique({ where: { id: plan.id }, select: { durationDays: true, status: true, price: true } }),
      readMembershipOfferEnabled(prisma),
    ]);
    return entry?.status === "active" && entry.durationDays === plan.days &&
      Boolean(getMembershipQuote(plan, Number(entry.price), enabled, now)?.special);
  } catch {
    // The homepage remains usable when sale availability cannot be verified.
    return false;
  }
}
