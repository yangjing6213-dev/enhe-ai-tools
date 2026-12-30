import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { authorizeLockedMemberDelivery, lockVipEntitlementUser, userHasVip } from "@/lib/membership";
import { isLegacyWordsBuyout, wordsPrice, wordsSlug, wordsSpecName } from "./product";

export const digestSchema = z.string().regex(/^[0-9a-f]{64}$/);
export const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export function wordsError(error: string, status: number) {
  return Response.json({ error }, { status, headers: privateHeaders });
}

export function isWordsOrigin(request: Request): boolean {
  const origins = new Set([new URL(request.url).origin]);
  for (const value of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.APP_URL]) {
    try { if (value) origins.add(new URL(value).origin); } catch { /* Invalid origins are not trusted. */ }
  }
  return origins.has(request.headers.get("origin") ?? "");
}

export async function readWordsRequest<T>(request: Request, schema: z.ZodType<T>) {
  if (!isWordsOrigin(request)) return wordsError("请在本站发起操作。", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json"
    || Number(request.headers.get("content-length")) > 1024) return wordsError("请求格式有误。", 400);
  const user = await getCurrentUser();
  if (!user) return wordsError("请先登录。", 401);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return wordsError("请重新检查作品和付款选项。", 400);
  return { userId: user.id, data: parsed.data };
}

// This append-only binding shares the order creation transaction. An indexed,
// user-specific fingerprint is enough to resume a work without storing its contents.
export function workBinding(userId: string, digest: string) {
  return {
    action: "order.words2027.bound",
    targetType: wordsSlug,
    targetId: createHash("sha256").update(JSON.stringify([userId, digest])).digest("hex"),
  };
}

export async function boundOrders(tx: Prisma.TransactionClient, userId: string, digest: string) {
  const rows = await tx.adminAuditLog.findMany({
    where: workBinding(userId, digest), select: { metadata: true },
  });
  return rows.flatMap(({ metadata }) => {
    if (metadata && typeof metadata === "object" && !Array.isArray(metadata) && typeof metadata.orderId === "string") {
      return [metadata.orderId];
    }
    return [];
  });
}

export const orderSelect = {
  id: true, orderStatus: true, userId: true, amount: true, toolId: true, orderType: true, isTestData: true,
  paymentMethod: true, createdAt: true, paidAt: true, activatedAt: true, toolPriceSpecName: true,
  tool: { select: { slug: true } },
  paymentTransaction: { select: { status: true, amount: true, refundState: true, refundedAt: true } },
  paymentProof: { select: { reviewStatus: true } },
  refundRecords: { select: { status: true } },
} satisfies Prisma.OrderSelect;

type WordsOrder = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function isPaidWorkOrder(order: WordsOrder, userId: string) {
  if (order.userId !== userId || order.tool?.slug !== wordsSlug || !order.toolId || order.isTestData
    || order.orderType !== "software_download" || order.orderStatus !== "activated"
    || !order.paidAt || !order.activatedAt
    || order.refundRecords.some(record => record.status !== "rejected")) return false;
  const payment = order.paymentTransaction;
  if (!payment) return order.paymentProof?.reviewStatus === "approved";
  return payment.status === "paid" && Number(payment.amount) === Number(order.amount) && !payment.refundedAt
    && (!payment.refundState || payment.refundState === "provider_rejected");
}

// Only existing orders may use the earlier 1 yuan price. New orders require the current price.
export function isWordsLinkOrder(order: Pick<WordsOrder, "toolPriceSpecName" | "amount">) {
  const amount = Number(order.amount);
  return order.toolPriceSpecName === wordsSpecName && (amount === wordsPrice || amount === 1);
}

export function canExport(order: WordsOrder, userId: string) {
  return isWordsLinkOrder(order) && isPaidWorkOrder(order, userId);
}

async function hasLegacyBuyout(userId: string, db: Pick<Prisma.TransactionClient, "toolPurchase">) {
  const purchase = await db.toolPurchase.findFirst({
    where: { userId, tool: { slug: wordsSlug } },
    select: { toolId: true, order: { select: orderSelect } },
  });
  return !!purchase && purchase.toolId === purchase.order.toolId
    && isLegacyWordsBuyout(purchase.order) && isPaidWorkOrder(purchase.order, userId);
}

export async function hasFreeAccess(userId: string): Promise<boolean> {
  return !!userId && (await userHasVip(userId) || await hasLegacyBuyout(userId, prisma));
}

// Called inside the share write transaction. A failed write must not consume
// membership usage, and an existing lifetime purchase takes priority over VIP.
export async function authorizeFreeShare(userId: string, tx: Prisma.TransactionClient): Promise<boolean> {
  if (!userId) return false;
  await lockVipEntitlementUser(tx, userId);
  const legacy = await tx.$queryRaw<{ id: string }[]>`
    SELECT o.id FROM orders o
    JOIN tool_purchases p ON p.order_id = o.id
    JOIN tools t ON t.id = p.tool_id
    WHERE p.user_id = ${userId} AND t.slug = ${wordsSlug}
    FOR UPDATE OF o
  `;
  if (legacy.length && await hasLegacyBuyout(userId, tx)) return true;
  return authorizeLockedMemberDelivery(userId, tx);
}
