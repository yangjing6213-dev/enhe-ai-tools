import { z } from "zod";
import { prisma } from "@/lib/db";
import { notifyAdminTransaction } from "@/lib/admin-transaction-notifications";
import { sendNewOrderAdminEmail } from "@/lib/admin-email-notifications";
import { sendUserFlowAdminEmail } from "@/lib/user-flow-admin-email";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { lockSoftwareEntitlement } from "@/lib/membership";
import { createOrderNo } from "@/lib/order";
import { unpaidOrderTimeoutMs } from "@/lib/order-payment-deadline";
import { wordsOrderPath, wordsPath, wordsPrice, wordsSlug, wordsSpecName } from "@/lib/words-2027/product";
import { boundOrders, canExport, digestSchema, hasFreeAccess, orderSelect, privateHeaders, readWordsRequest, wordsError, workBinding } from "@/lib/words-2027/orders";

const checkout = z.object({ digest: digestSchema, paymentMethod: z.enum(["alipay", "wechat"]) }).strict();

export async function POST(request: Request) {
  const input = await readWordsRequest(request, checkout);
  if (input instanceof Response) return input;
  const { userId, data: { digest, paymentMethod } } = input;
  if (await hasFreeAccess(userId)) return Response.json({ free: true }, { headers: privateHeaders });
  const result = await prisma.$transaction(async tx => {
    const tool = await tx.tool.findFirst({
      where: { slug: wordsSlug, type: "online", status: "published" },
      select: { id: true, priceSpecs: { where: { status: "active" }, select: { id: true, name: true, price: true } } },
    });
    if (!tool) return wordsError("付款通道暂未开放，仍可免费预览。", 503);

    // Serialise checkout attempts for this user and product, including rapid double taps.
    await lockSoftwareEntitlement(tx, userId, tool.id);
    const ids = await boundOrders(tx, userId, digest);
    const cutoff = new Date(Date.now() - unpaidOrderTimeoutMs);
    if (ids.length) {
      const previous = await tx.order.findFirst({
        where: {
          id: { in: ids }, userId, toolId: tool.id, orderType: "software_download",
          // Only the cashier can reconcile a timed-out payment. Elapsed time is
          // not proof of cancellation while a provider callback may be in flight.
          orderStatus: { notIn: ["cancelled", "refunded"] },
        },
        select: orderSelect, orderBy: { createdAt: "desc" },
      });
      if (previous) {
        if (canExport(previous, userId)) return { orderId: previous.id, url: wordsOrderPath(previous.id) };
        if (previous.orderStatus !== "pending_payment" || previous.toolPriceSpecName !== wordsSpecName || Number(previous.amount) !== wordsPrice ||
          previous.paymentTransaction?.status === "paid") return wordsError("原订单状态待核对，请查看我的订单，勿重复付款。", 409);
        const suffix = previous.paymentMethod === paymentMethod ? "" : "?existingChannel=1";
        return { orderId: previous.id, url: `/orders/${previous.id}/pay${suffix}` };
      }
    }

    const spec = tool.priceSpecs.find(item => item.name === wordsSpecName && Number(item.price) === wordsPrice);
    if (!spec) return wordsError("当前价格待核对，暂时无法付款。", 503);
    const recent = await tx.order.count({ where: { userId, toolId: tool.id, createdAt: { gt: cutoff } } });
    if (recent >= 10) return wordsError("下单过于频繁，请稍后再试。", 429);
    const order = await tx.order.create({
      data: {
        orderNo: createOrderNo(), userId, toolId: tool.id, toolPriceSpecId: spec.id, toolPriceSpecName: spec.name,
        orderType: "software_download", amount: wordsPrice, paymentMethod, orderStatus: "pending_payment",
      },
      select: { id: true },
    });
    await tx.adminAuditLog.create({
      data: {
        ...workBinding(userId, digest), summary: "订单已绑定一份「AI 想对你说」分享作品。",
        metadata: { orderId: order.id },
      },
    });
    await notifyAdminTransaction(tx, order.id, "created");
    return { orderId: order.id, url: `/orders/${order.id}/pay`, createdToolId: tool.id };
  });
  if (result instanceof Response) return result;
  const { orderId, url } = result;
  if (result.createdToolId) {
    await trackAnalyticsEvent({
      eventName: "create_order", path: wordsPath, entityType: "order", entityId: orderId, userId,
      metadata: { orderType: "software_download", toolId: result.createdToolId, toolType: "online", amount: String(wordsPrice) },
    });
    await sendUserFlowAdminEmail(() => sendNewOrderAdminEmail(orderId), "order_created");
  }
  return Response.json({ orderId, url }, { headers: privateHeaders });
}
