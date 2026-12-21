import type { Prisma } from "@prisma/client";
import type { MembershipTier } from "./membership-plans";

export const MEMBERSHIP_OFFER_KEY = "membership_ultimate_offer_enabled";
export const membershipOffer = {
  start: Date.parse("2026-12-31T00:00:00+08:00"),
  end: Date.parse("2027-02-01T00:00:00+08:00"),
  dates: "2026/12/31 – 2027/01/31",
  amount: 99,
} as const;

// A missing setting schedules the campaign on first deploy. Invalid values fail closed.
export function isMembershipOfferEnabled(value?: string | null) {
  return value == null || value === "true";
}

export async function readMembershipOfferEnabled(db: Pick<Prisma.TransactionClient, "siteSetting">) {
  const setting = await db.siteSetting.findUnique({ where: { key: MEMBERSHIP_OFFER_KEY }, select: { value: true } });
  return isMembershipOfferEnabled(setting?.value);
}

export function parseMembershipPrice(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const price = Number(value);
  return price > 0 ? price : null;
}

export function getMembershipQuote(
  plan: { tier: MembershipTier }, regular: number, enabled: boolean, now = Date.now(),
) {
  if (parseMembershipPrice(String(regular)) === null) return null;
  const special = enabled && plan.tier === "ultimate" && regular >= membershipOffer.amount &&
    now >= membershipOffer.start && now < membershipOffer.end;
  return { amount: special ? membershipOffer.amount : regular, regular, special };
}
