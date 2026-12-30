import { Prisma, type PrismaClient } from "@prisma/client";
import { createAdminAuditCreateData, type AuditRequestContext } from "@/lib/admin-audit";
import { canReceiveOrderDelivery, canSendOrderDelivery, DeliveryError, parseDelivery, type DeliveryOrder } from "@/lib/order-delivery";
import { discardDeliveryFiles, readDeliveryDocument, saveDeliveryDocument, type StoredDeliveryAttachment } from "@/lib/order-delivery-storage";

const eventType = { action: "order_delivery_sent", targetType: "order" };
const eventSelect = { id: true, targetId: true, metadata: true, createdAt: true };
const orderSelect = {
  id: true, orderNo: true, userId: true, orderStatus: true,
  paymentTransaction: { select: { status: true, refundRecordId: true, refundState: true } },
  refundRecords: { select: { status: true } }
};
type Order = DeliveryOrder & { id: string; userId: string };
type DeliveryEvent = Prisma.AdminAuditLogGetPayload<{ select: typeof eventSelect }>;
export type Delivery = {
  id: string;
  createdAt: Date;
  message: string;
  attachments: StoredDeliveryAttachment[];
  unavailable?: boolean;
};

// One event per form submission. A repeat request never sends another notification,
// even if the buyer has read it or it has aged out of the inbox.
export async function sendOrderDelivery(
  db: PrismaClient, adminId: string, orderId: string, form: FormData, context: AuditRequestContext
) {
  const { submissionId, files, message } = parseDelivery(form);
  const id = `delivery-${submissionId}`;
  const [admin, order, previous] = await Promise.all([
    db.user.findFirst({ where: { id: adminId, role: "admin", status: "active" }, select: { id: true } }),
    db.order.findUnique({ where: { id: orderId }, select: orderSelect }),
    db.adminAuditLog.findUnique({ where: { id }, select: { targetId: true, adminId: true } })
  ]);
  if (!admin || !order || !canSendOrderDelivery(order)) throw new DeliveryError("请核对管理员权限、付款状态及退款进度。");
  if (previous) {
    if (previous.targetId !== orderId || previous.adminId !== adminId) throw new DeliveryError("请刷新页面后重新提交。");
    return id;
  }

  // Finish the potentially slow file I/O before taking the same order lock as refunds.
  const document = await saveDeliveryDocument(orderId, order.userId, message, files);
  const cleanup = () => discardDeliveryFiles([document, ...document.attachments]);
  try {
    const inserted = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`);
      const current = await tx.order.findUnique({ where: { id: orderId }, select: orderSelect });
      if (!current || current.userId !== order.userId || !canSendOrderDelivery(current)) {
        throw new DeliveryError("订单状态已变化，本次未发货。请刷新页面核对。");
      }
      const duplicate = await tx.adminAuditLog.findUnique({ where: { id }, select: { targetId: true, adminId: true } });
      if (duplicate) {
        if (duplicate.targetId !== orderId || duplicate.adminId !== adminId) throw new DeliveryError("请刷新页面后重新提交。");
        return false;
      }
      await tx.adminAuditLog.create({
        data: {
          id,
          ...createAdminAuditCreateData({
            ...eventType, adminId, targetId: orderId,
            summary: `订单已发货，附件 ${files.length} 个`,
            metadata: { documentId: document.id, attachmentCount: files.length }
          }, context)
        }
      });
      await tx.notification.create({ data: {
        id, userId: current.userId, senderId: adminId, type: "order_delivery", title: "订单已发货",
        content: `订单 ${current.orderNo} 已发货，请查看交付内容。`,
        linkUrl: `/orders/${current.id}#${id}`
      } });
      return true;
    });
    if (!inserted) await cleanup();
  } catch (error) {
    // A dropped connection can also mean the transaction committed. Only
    // remove this attempt's files if the committed record does not reference them.
    const committed = await db.adminAuditLog.findFirst({
      where: { id, ...eventType, metadata: { path: ["documentId"], equals: document.id } }, select: { id: true }
    });
    if (committed) return id;
    await cleanup();
    throw error;
  }
  return id;
}

async function readEvent(event: DeliveryEvent, order: Order): Promise<Delivery> {
  const { id, createdAt, metadata } = event;
  try {
    if (event.targetId !== order.id || !metadata || typeof metadata !== "object" ||
      !("documentId" in metadata) || typeof metadata.documentId !== "string") throw new Error("INVALID_DELIVERY");
    const data = await readDeliveryDocument(metadata.documentId, order.id, order.userId);
    return { id, createdAt, ...data };
  } catch {
    console.error("[order-delivery] Private delivery unavailable", id);
    return { id, createdAt, message: "", attachments: [], unavailable: true };
  }
}

export async function getOrderDeliveries(db: PrismaClient, order: Order, asAdmin = false) {
  if (!asAdmin && !canReceiveOrderDelivery(order)) return [];
  const events = await db.adminAuditLog.findMany({
    where: { ...eventType, targetId: order.id }, select: eventSelect, orderBy: { createdAt: "desc" }
  });
  return Promise.all(events.map(event => readEvent(event, order)));
}

async function getVisibleDeliveries(db: PrismaClient, ids: string[], userId: string | null) {
  const result = new Map<string, Delivery>();
  if (!ids.length) return result;
  const events = await db.adminAuditLog.findMany({ where: { ...eventType, id: { in: ids } }, select: eventSelect });
  const orders = await db.order.findMany({
    where: { id: { in: events.flatMap(e => e.targetId ? [e.targetId] : []) }, ...(userId === null ? {} : { userId }) },
    select: orderSelect
  });
  const visible = new Map(orders.filter(order => userId === null || canReceiveOrderDelivery(order)).map(order => [order.id, order]));
  await Promise.all(events.map(async event => {
    const order = event.targetId && visible.get(event.targetId);
    if (order) result.set(event.id, await readEvent(event, order));
  }));
  return result;
}

export function getInboxDeliveries(db: PrismaClient, userId: string, messages: { id: string; type: string }[]) {
  return getVisibleDeliveries(db, messages.filter(item => item.type === "order_delivery").map(item => item.id), userId);
}

export async function getDeliveryForViewer(db: PrismaClient, id: string, viewer: { id: string; role: string }) {
  const deliveries = await getVisibleDeliveries(db, [id], viewer.role === "admin" ? null : viewer.id);
  return deliveries.get(id) ?? null;
}
