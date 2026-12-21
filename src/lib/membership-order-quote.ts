import type { Order, Prisma } from "@prisma/client";
import { createAdminAuditCreateData } from "./admin-audit";
import { getMembershipPlan } from "./membership-plans";
import type { getMembershipQuote } from "./membership-pricing";

type QuoteStore = Pick<Prisma.TransactionClient, "adminAuditLog">;
type MembershipOrder = Pick<Order, "id" | "planId" | "userId" | "amount">;
const action = "order.membership.quoted";

export function recordMembershipOrderQuote(
  tx: QuoteStore, order: MembershipOrder, quote: NonNullable<ReturnType<typeof getMembershipQuote>>,
) {
  return tx.adminAuditLog.create({ data: createAdminAuditCreateData({
    action, targetType: "order", targetId: order.id,
    summary: "Recorded membership price at checkout.",
    metadata: {
      planId: order.planId, userId: order.userId, amount: order.amount.toFixed(2),
      regular: quote.regular.toFixed(2), special: quote.special,
    },
  }) });
}

export async function matchesMembershipOrderQuote(tx: QuoteStore, order: MembershipOrder) {
  const plan = getMembershipPlan(order.planId);
  if (!plan || !order.amount.greaterThan(0)) return false;
  const snapshot = await tx.adminAuditLog.findFirst({
    where: { action, targetType: "order", targetId: order.id },
    select: { metadata: true },
  });
  // Orders issued before configurable pricing only allowed the original fixed price.
  if (!snapshot) return order.amount.equals(plan.amount);
  const data = snapshot.metadata;
  return !!data && typeof data === "object" && !Array.isArray(data) &&
    data.userId === order.userId && data.planId === order.planId && data.amount === order.amount.toFixed(2);
}
