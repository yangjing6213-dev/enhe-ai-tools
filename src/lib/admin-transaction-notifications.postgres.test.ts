import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { notifyAdminTransaction } from "@/lib/admin-transaction-notifications";

const url = process.env.ENHE_MEMBERSHIP_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (
    !["postgres:", "postgresql:"].includes(parsed.protocol) ||
    parsed.hostname !== "127.0.0.1" || parsed.pathname !== "/enhe_membership_test" ||
    !["", "?schema=public"].includes(parsed.search)
  ) {
    throw new Error("Transaction notification tests require the dedicated local enhe_membership_test database.");
  }
}

describe.skipIf(!url)("administrator transaction inbox on isolated PostgreSQL", () => {
  let db: PrismaClient;
  beforeAll(() => { db = new PrismaClient({ datasourceUrl: url }); });
  afterAll(() => db?.$disconnect());

  // Roll back fixtures and all notifications, including those for other concurrent synthetic admins.
  async function inRollback(check: (tx: Prisma.TransactionClient, adminId: string) => Promise<void>) {
    const rollback = `rollback-${randomUUID()}`;
    await expect(db.$transaction(async tx => {
      const admin = await tx.user.create({ data: { role: "admin", passwordHash: "isolated-fixture" } });
      await check(tx, admin.id);
      throw new Error(rollback);
    })).rejects.toThrow(rollback);
  }

  it("rolls back the order and the already visible notification together", async () => {
    const id = randomUUID();
    const linkUrl = `/admin/orders/${id}`;
    await inRollback(async (tx, adminId) => {
      await tx.order.create({ data: {
        id, orderNo: `LOCAL-${id}`, amount: 99, user: { create: { passwordHash: "isolated-fixture" } },
      } });
      await notifyAdminTransaction(tx, id, "created");
      expect(await tx.notification.count({ where: { userId: adminId, linkUrl } })).toBe(1);
    });
    expect(await db.order.count({ where: { id } })).toBe(0);
    expect(await db.notification.count({ where: { linkUrl } })).toBe(0);
  });

  it.each(["order", "buyer"])("excludes a marked test %s independently", async marked => {
    await inRollback(async tx => {
      const order = await tx.order.create({ data: {
        orderNo: `LOCAL-${randomUUID()}`, amount: 99, isTestData: marked === "order",
        user: { create: { passwordHash: "isolated-fixture", isTestData: marked === "buyer" } },
      } });
      expect(await notifyAdminTransaction(tx, order.id, "created")).toBe(0);
      expect(await tx.notification.count({ where: { linkUrl: `/admin/orders/${order.id}` } })).toBe(0);
    });
  });

  it("uses the refund amount and admin link once per stage even on replay", async () => {
    await inRollback(async (tx, adminId) => {
      const order = await tx.order.create({ data: {
        orderNo: `LOCAL-${randomUUID()}`, orderStatus: "paid", amount: 99,
        user: { create: { passwordHash: "isolated-fixture" } },
      } });
      const refund = await tx.orderRefundRecord.create({ data: {
        orderId: order.id, amount: "12.30", reason: "internal fixture", status: "pending",
      } });
      for (const event of ["refund_requested", "refund_processing", "refund_processing"] as const) {
        await notifyAdminTransaction(tx, order.id, event, { refundId: refund.id });
      }
      const rows = await tx.notification.findMany({ where: { userId: adminId } });
      expect(rows.map(row => row.type).sort()).toEqual(["admin_transaction_refund_processing", "admin_transaction_refund_requested"]);
      for (const row of rows) {
        expect(row.linkUrl).toBe(`/admin/refunds/${refund.id}`);
        expect(row.content).toContain("¥12.30");
        expect(row.content).not.toContain("¥99.00");
        expect(row.content).not.toContain("internal fixture");
      }
    });
  });
});
