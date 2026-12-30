import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getInboxDeliveries, getDeliveryForViewer, getOrderDeliveries, sendOrderDelivery } from "@/lib/order-delivery-service";

const url = process.env.ENHE_MEMBERSHIP_TEST_DATABASE_URL;
if (url) {
  const db = new URL(url);
  if (db.hostname !== "127.0.0.1" || db.pathname !== "/enhe_membership_test" ||
    !["postgres:", "postgresql:"].includes(db.protocol) || !["", "?schema=public"].includes(db.search)) {
    throw new Error("Delivery tests require the dedicated local test database.");
  }
}

describe.skipIf(!url)("private order deliveries on isolated PostgreSQL", () => {
  let db: PrismaClient;
  let dir: string;
  const admin = { id: randomUUID(), role: "admin" };
  const buyer = { id: randomUUID(), role: "user" };
  const other = { id: randomUUID(), role: "user" };
  const orderId = randomUUID();
  const submissionId = randomUUID();
  const purchase = { id: orderId, userId: buyer.id, orderStatus: "paid", paymentTransaction: null, refundRecords: [] };
  const form = (id = submissionId) => {
    const data = new FormData();
    data.set("submissionId", id);
    data.set("message", "私有交付说明");
    data.set("attachments", new File(["demo"], "示例.txt", { type: "text/plain" }));
    return data;
  };
  const send = (data: FormData, actorId = admin.id) => sendOrderDelivery(db, actorId, orderId, data, {});
  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: url });
    dir = await mkdtemp(join(tmpdir(), "enhe-order-test-"));
    vi.stubEnv("PRIVATE_UPLOAD_DIR", dir);
    await db.user.createMany({ data: [admin, buyer, other].map(({ id }) => ({
      id, role: id === admin.id ? "admin" : "user", passwordHash: "isolated-fixture", isTestData: true
    })) });
    await db.order.create({ data: {
      id: orderId, userId: buyer.id, orderNo: "LOCAL-" + orderId, amount: 29, orderStatus: "paid", isTestData: true
    } });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (dir) await rm(dir, { recursive: true, force: true });
    await db.notification.deleteMany({ where: { senderId: admin.id, userId: buyer.id } });
    await db.adminAuditLog.deleteMany({ where: { adminId: admin.id, targetId: orderId } });
    await db.order.deleteMany({ where: { id: orderId, isTestData: true } });
    await db.user.deleteMany({ where: { id: { in: [admin.id, buyer.id, other.id] }, isTestData: true } });
    await db.$disconnect();
  });

  it("allows only administrators and creates a single private delivery on concurrent retries", async () => {
    await expect(send(form(), other.id)).rejects.toThrow();
    expect(await readdir(dir)).toHaveLength(0);
    await Promise.all([send(form()), send(form())]);
    const notifications = await db.notification.findMany({ where: { senderId: admin.id } });
    expect(notifications).toHaveLength(1);
    const notification = notifications[0];
    expect(notification).toMatchObject({ userId: buyer.id, type: "order_delivery", readAt: null });
    expect(notification.linkUrl).toBe(`/orders/${orderId}#${notification.id}`);
    expect(notification.content).not.toContain("私有交付说明");
    const events = await db.adminAuditLog.findMany({ where: { adminId: admin.id, targetId: orderId } });
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events)).not.toMatch(/私有交付说明|示例\.txt/);
    expect(await readdir(join(dir, "order-deliveries"))).toHaveLength(2);
    const inbox = await getInboxDeliveries(db, buyer.id, notifications);
    const delivery = inbox.get(notification.id);
    expect(delivery?.message).toBe("私有交付说明");
    expect(delivery?.attachments[0].fileName).toBe("示例.txt");
    expect((await getInboxDeliveries(db, other.id, notifications)).size).toBe(0);
    expect(await getDeliveryForViewer(db, notification.id, other)).toBeNull();
    expect(await getDeliveryForViewer(db, notification.id, admin)).toEqual(delivery);
    expect(await getDeliveryForViewer(db, notification.id, buyer)).toEqual(delivery);

    // Normal inbox expiry must not remove the purchased content.
    await db.notification.delete({ where: { id: notification.id } });
    expect((await getOrderDeliveries(db, purchase))[0]).toEqual(delivery);
    await send(form());
    expect(await db.notification.count({ where: { senderId: admin.id } })).toBe(0);

    await send(form(randomUUID()));
    expect(await getOrderDeliveries(db, purchase)).toHaveLength(2);
    expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).orderStatus).toBe("paid");
    await db.order.update({ where: { id: orderId }, data: { orderStatus: "refunded" } });
    await expect(send(form(randomUUID()))).rejects.toThrow();
    expect(await getDeliveryForViewer(db, notification.id, buyer)).toBeNull();
    expect(await getDeliveryForViewer(db, notification.id, admin)).toEqual(delivery);
  });
});
