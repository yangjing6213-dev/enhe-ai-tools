"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertValidCsrfToken } from "@/lib/csrf";
import { lockVipEntitlementUser } from "@/lib/membership";
import { getMembershipPlan } from "@/lib/membership-plans";
import { getMembershipQuote, parseMembershipPrice, readMembershipOfferEnabled } from "@/lib/membership-pricing";
import { recordMembershipOrderQuote } from "@/lib/membership-order-quote";
import { createOrderNo } from "@/lib/order";
import { notifyAdminTransaction } from "@/lib/admin-transaction-notifications";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { isOrderPaymentExpired } from "@/lib/order-payment-deadline";
import { expireUnpaidOrder } from "@/lib/order-expiry";
import { Prisma } from "@prisma/client";
import { buildLocalePath } from "@/lib/seo";

export async function createMembershipOrderAction(formData: FormData) {
  const locale = formData.get("locale") === "en" ? "en" : "zh";
  const path = buildLocalePath("/membership", locale);
  const user = await requireUser(locale);
  await assertValidCsrfToken(formData.get("csrfToken"));
  const plan = getMembershipPlan(String(formData.get("planId") ?? ""));
  const method = z.enum(["wechat", "alipay"]).safeParse(formData.get("paymentMethod"));
  if (!plan || !method.success) redirect(`${path}?status=unavailable`);

  const pendingWhere = { userId: user.id, planId: plan.id, orderType: "vip", orderStatus: "pending_payment" } as const;
  const previousOrder = await prisma.order.findFirst({ where: pendingWhere, select: { id: true, createdAt: true } });
  if (previousOrder && isOrderPaymentExpired(previousOrder.createdAt)) await expireUnpaidOrder(previousOrder.id);

  const result = await prisma.$transaction(async tx => {
    await lockVipEntitlementUser(tx, user.id);
    // Keep the plan and campaign switch consistent with a concurrent admin save.
    await tx.$queryRaw(Prisma.sql`SELECT id FROM vip_plans WHERE id = ${plan.id} FOR SHARE`);
    const offered = await tx.vipPlan.findUnique({ where: { id: plan.id } });
    if (!offered || offered.status !== "active" || offered.durationDays !== plan.days) {
      return { status: "unavailable" } as const;
    }
    const quote = getMembershipQuote(plan, Number(offered.price), await readMembershipOfferEnabled(tx));
    if (!quote) return { status: "unavailable" } as const;
    if (parseMembershipPrice(formData.get("expectedAmount")) !== quote.amount) {
      return { status: "price-changed" } as const;
    }
    if (plan.days === 0 && await tx.membership.findFirst({
      where: { userId: user.id, planId: plan.id, status: "active", isLifetime: true },
      select: { id: true },
    })) return { status: "already-active" } as const;

    const pending = await tx.order.findFirst({ where: pendingWhere, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (pending) {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${pending.id} FOR UPDATE`);
      const current = await tx.order.findFirst({
        where: { id: pending.id, ...pendingWhere },
        select: { id: true, amount: true, paymentMethod: true, paymentTransaction: { select: { id: true } } },
      });
      if (current) {
        if (!current.amount.equals(quote.amount)) return { status: "price-pending" } as const;
        if (!current.paymentTransaction && current.paymentMethod !== method.data) {
          await tx.order.update({ where: { id: current.id }, data: { paymentMethod: method.data } });
          await notifyAdminTransaction(tx, current.id, "method_changed", { occurrence: crypto.randomUUID() });
        }
        return { orderId: current.id, channelKept: Boolean(current.paymentTransaction && current.paymentMethod !== method.data) } as const;
      }
    }
    const order = await tx.order.create({
      data: {
        orderNo: createOrderNo(), userId: user.id, orderType: "vip", planId: plan.id,
        amount: quote.amount, paymentMethod: method.data, orderStatus: "pending_payment",
      },
      select: { id: true, planId: true, userId: true, amount: true },
    });
    await recordMembershipOrderQuote(tx, order, quote);
    await notifyAdminTransaction(tx, order.id, "created");
    return { orderId: order.id, created: true } as const;
  });
  if ("status" in result) redirect(`${path}?status=${result.status}`);
  if ("created" in result) {
    await trackAnalyticsEvent({
      eventName: "create_order",
      path,
      entityType: "order",
      entityId: result.orderId,
      userId: user.id,
      metadata: { orderType: "vip", planId: plan.id, locale },
    }).catch(() => {
      // Analytics failure must not interrupt payment for a created order.
    });
  }
  redirect(`/orders/${result.orderId}/pay${"channelKept" in result && result.channelKept ? "?existingChannel=1" : ""}`);
}
