import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildZpaySignedParams } from "@/lib/zpay";
import { activateOrderFromZpayNotify, ensureZpayPaymentForOrder } from "@/lib/zpay-orders";
import { expireUnpaidOrder } from "@/lib/order-expiry";
import type { ZpayConfig } from "@/lib/zpay-config";
import { membershipPlans, selectActiveMembership } from "@/lib/membership-plans";
import { authorizeMemberDelivery, revokeEntitlementsForRefundedOrder } from "@/lib/membership";
import { createMembershipOrderAction } from "@/app/membership/actions";

vi.mock("@/lib/analytics", () => ({ trackAnalyticsEvent: vi.fn(async () => {}) }));
const fixture = vi.hoisted(() => ({ user: vi.fn(), db: undefined as PrismaClient | undefined }));
vi.mock("@/lib/db", () => ({ get prisma() { return fixture.db; } }));
vi.mock("@/lib/auth", () => ({ requireUser: fixture.user }));
vi.mock("@/lib/csrf", () => ({ assertValidCsrfToken: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

const url = process.env.ENHE_MEMBERSHIP_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (parsed.hostname !== "127.0.0.1" || parsed.pathname !== "/enhe_membership_test") {
    throw new Error("Membership commerce tests require the dedicated local enhe_membership_test database.");
  }
}

const config: ZpayConfig = {
  mode: "live", siteUrl: "http://127.0.0.1:3188", apiBase: "http://127.0.0.1:3188",
  pid: "local-membership-fixture", key: "local-integration-key", defaultType: "wxpay",
};

describe.skipIf(!url)("membership commerce on isolated PostgreSQL", () => {
  let db: PrismaClient;
  const fixtureTime = new Date(Date.now() - 1000);
  const day = 24 * 60 * 60 * 1000;

  beforeAll(() => { db = new PrismaClient({ datasourceUrl: url }); fixture.db = db; });
  afterAll(() => db?.$disconnect());

  it("binds the campaign quote through payment and callback, including expiry and changed prices", async () => {
    const buyer = await db.user.create({ data: { passwordHash: "isolated-fixture" } });
    const plan = membershipPlans[2];
    fixture.user.mockResolvedValue(buyer);
    const request = new FormData();
    request.set("planId", plan.id);
    request.set("paymentMethod", "wechat");
    request.set("expectedAmount", "1");
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-05T08:00:00Z"));
    try {
      await expect(createMembershipOrderAction(request)).rejects.toThrow("price-changed");
      expect(await db.order.count({ where: { userId: buyer.id } })).toBe(0);
      request.set("expectedAmount", "99");
      await expect(createMembershipOrderAction(request)).rejects.toThrow(/\/orders\/[^/]+\/pay/);
      now.mockReturnValue(Date.parse("2027-02-01T08:00:00Z"));
      await expect(createMembershipOrderAction(request)).rejects.toThrow("price-changed");
      request.set("expectedAmount", "299");
      await expect(createMembershipOrderAction(request)).rejects.toThrow("price-pending");
    } finally {
      now.mockRestore();
    }
    const orders = await db.order.findMany({ where: { userId: buyer.id } });
    expect(orders).toHaveLength(1);
    const [order] = orders;
    expect(order.amount.toFixed(2)).toBe("99.00");
    const provider = vi.fn(async () => ({ code: 1, qrcode: "https://payment.example.test/local-qr", trade_no: "local-offer" }));
    const prepare = () => ensureZpayPaymentForOrder({ orderId: order.id, userId: buyer.id }, { db, config, requestPayment: provider });
    await db.order.update({ where: { id: order.id }, data: { amount: plan.amount } });
    await expect(prepare()).rejects.toThrow("MEMBERSHIP_ORDER_BINDING_MISMATCH");
    expect(provider).not.toHaveBeenCalled();
    await db.order.update({ where: { id: order.id }, data: { amount: order.amount } });
    expect((await prepare()).transaction.amount.toFixed(2)).toBe("99.00");
    const pay = (money: string) => activateOrderFromZpayNotify(buildZpaySignedParams({
      pid: config.pid, out_trade_no: order.orderNo, trade_no: "local-offer",
      money, type: "wxpay", trade_status: "TRADE_SUCCESS",
    }, config.key), { db, config });
    expect((await pay("1.00")).ok).toBe(false);
    expect((await pay("99.00")).ok).toBe(true);
    expect(await db.membership.count({ where: { userId: buyer.id, isLifetime: true, status: "active" } })).toBe(1);
  }, 20_000);

  it("notifies each active administrator once on concurrent VIP payment callbacks and never on invalid payment", async () => {
    const users = await Promise.all(([
      { role: "admin" }, { role: "admin" }, { role: "admin", status: "disabled" },
      { role: "admin", isTestData: true }, { role: "user" },
    ] as const).map(data => db.user.create({ data: { ...data, passwordHash: "isolated-fixture" } })));
    const [admin, other, disabled, testAdmin, buyer] = users;
    const plan = membershipPlans[0];
    const order = await db.order.create({ data: {
      userId: buyer.id, orderNo: `LOCAL-${randomUUID()}`, orderType: "vip", planId: plan.id,
      amount: plan.amount, paymentMethod: "wechat",
    } });
    const callback = (amount = order.amount.toFixed(2)) => activateOrderFromZpayNotify(buildZpaySignedParams({
      pid: config.pid, out_trade_no: order.orderNo, trade_no: "private-provider-reference",
      money: amount, type: "wxpay", trade_status: "TRADE_SUCCESS",
    }, config.key), { db, config });
    const inbox = () => db.notification.findMany({ where: {
      userId: { in: users.map(u => u.id) }, linkUrl: `/admin/orders/${order.id}`,
    } });
    try {
      expect((await callback("0.01")).ok).toBe(false);
      expect(await inbox()).toHaveLength(0);
      expect((await Promise.all([callback(), callback()])).every(r => r.ok)).toBe(true);
      const rows = await inbox();
      expect(rows.map(n => n.userId).sort()).toEqual([admin.id, other.id].sort());
      for (const row of rows) {
        expect(row).toMatchObject({ type: "admin_transaction_paid", readAt: null });
        expect(row.content).toContain(order.orderNo);
        expect(row.content).toContain(order.amount.toFixed(2));
        expect(row.content).not.toContain("private-provider-reference");
      }
      await db.notification.update({ where: { id: rows[0].id }, data: { readAt: new Date() } });
      await callback();
      expect((await inbox()).filter(row => row.readAt)).toHaveLength(1);
      expect(await inbox()).toHaveLength(2);
    } finally {
      await db.user.deleteMany({ where: { id: { in: [admin.id, other.id, disabled.id, testAdmin.id] } } });
    }
  }, 20_000);

  it("activates the specified plan once, renews in order, and revokes only the refunded order", async () => {
    const user = await db.user.create({
      data: { email: `member-fixture-${randomUUID()}@example.test`, passwordHash: "isolated-fixture" },
    });
    const makeOrder = (plan: (typeof membershipPlans)[number], paymentMethod: "wechat" | "alipay") => db.order.create({
      data: { userId: user.id, orderNo: `LOCAL-${randomUUID()}`, orderType: "vip", planId: plan.id, amount: plan.amount, paymentMethod },
    });
    const notify = (order: Awaited<ReturnType<typeof makeOrder>>, money = order.amount.toFixed(2)) =>
      activateOrderFromZpayNotify(buildZpaySignedParams({
        pid: config.pid, out_trade_no: order.orderNo, trade_no: `SYNTHETIC-${order.id}`,
        money, type: order.paymentMethod === "wechat" ? "wxpay" : "alipay", trade_status: "TRADE_SUCCESS",
      }, config.key), { db, config, now: () => fixtureTime });

    const initial = await makeOrder(membershipPlans[0], "wechat");
    expect((await notify(initial, "0.01")).ok).toBe(false);
    expect(await db.membership.count({ where: { userId: user.id } })).toBe(0);

    const repeated = await Promise.all([notify(initial), notify(initial)]);
    expect(repeated.every(result => result.ok)).toBe(true);
    const initialGrant = await db.membership.findUniqueOrThrow({ where: { sourceOrderId: initial.id } });
    expect(initialGrant.endTime).toEqual(new Date(fixtureTime.getTime() + 30 * day));
    expect(await db.membership.count({ where: { userId: user.id } })).toBe(1);

    const renewal = await makeOrder(membershipPlans[0], "alipay");
    const higherTier = await makeOrder(membershipPlans[1], "wechat");
    expect((await notify(renewal)).ok).toBe(true);
    expect((await notify(higherTier)).ok).toBe(true);
    const renewalGrant = await db.membership.findUniqueOrThrow({ where: { sourceOrderId: renewal.id } });
    expect(renewalGrant.startTime).toEqual(initialGrant.endTime);
    expect(renewalGrant.endTime).toEqual(new Date(fixtureTime.getTime() + 60 * day));

    const readGrants = () => db.membership.findMany({ where: { userId: user.id } });
    expect(selectActiveMembership(await readGrants(), fixtureTime)?.planId).toBe(higherTier.planId);
    expect(await db.membership.findUnique({ where: { sourceOrderId: higherTier.id } })).toMatchObject({ firstUsedAt: null });
    expect(await authorizeMemberDelivery(user.id, db)).toBe(true);
    expect(await db.membership.findUnique({ where: { sourceOrderId: higherTier.id } })).toMatchObject({ firstUsedAt: expect.any(Date) });
    expect(await db.membership.findUnique({ where: { sourceOrderId: renewal.id } })).toMatchObject({ firstUsedAt: null });

    await db.$transaction(async tx => {
      await revokeEntitlementsForRefundedOrder(tx, higherTier, fixtureTime);
      await tx.order.update({ where: { id: higherTier.id }, data: { orderStatus: "refunded" } });
    });
    expect((await notify(higherTier)).ok).toBe(true);
    expect(selectActiveMembership(await readGrants(), fixtureTime)?.sourceOrderId).toBe(initial.id);
    expect(await db.membership.findUnique({ where: { sourceOrderId: higherTier.id } })).toMatchObject({ status: "cancelled" });

    await db.$transaction(async tx => {
      await revokeEntitlementsForRefundedOrder(tx, initial, fixtureTime);
      await tx.order.update({ where: { id: initial.id }, data: { orderStatus: "refunded" } });
    });
    expect(selectActiveMembership(await readGrants(), fixtureTime)).toMatchObject({
      sourceOrderId: renewal.id, startTime: fixtureTime, endTime: initialGrant.endTime,
    });

    const ultimate = await makeOrder(membershipPlans[2], "alipay");
    expect((await notify(ultimate)).ok).toBe(true);
    expect(selectActiveMembership(await readGrants(), fixtureTime)).toMatchObject({
      sourceOrderId: ultimate.id, endTime: null, isLifetime: true,
    });
  }, 20_000);

  it("prepares the right payment channel and amount, and expires stale member orders", async () => {
    const user = await db.user.create({
      data: { email: `member-payment-${randomUUID()}@example.test`, passwordHash: "isolated-fixture" },
    });
    const superPlan = membershipPlans[1];
    const makeOrder = (amount: number, createdAt: Date, paymentMethod: "wechat" | "alipay" | null) => db.order.create({
      data: {
        userId: user.id, orderNo: `LOCAL-${randomUUID()}`, orderType: "vip", planId: superPlan.id,
        amount, paymentMethod, createdAt,
      },
    });
    const provider = vi.fn(async () => ({ code: 1, qrcode: "https://payment.example.test/local-qr", trade_no: "local-provider-test" }));
    const prepare = (id: string) => ensureZpayPaymentForOrder(
      { orderId: id, userId: user.id }, { db, config, requestPayment: provider },
    );
    const wrongAmount = await makeOrder(1, new Date(), "wechat");
    const missingChannel = await makeOrder(superPlan.amount, new Date(), null);
    await expect(prepare(wrongAmount.id)).rejects.toThrow("MEMBERSHIP_ORDER_BINDING_MISMATCH");
    await expect(prepare(missingChannel.id)).rejects.toThrow("MEMBERSHIP_ORDER_BINDING_MISMATCH");
    expect(provider).not.toHaveBeenCalled();

    const valid = await makeOrder(superPlan.amount, new Date(), "alipay");
    const prepared = await prepare(valid.id);
    expect(prepared.transaction.paymentType).toBe("alipay");
    expect(prepared.transaction.amount.toFixed(2)).toBe("199.00");
    expect(provider).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      params: expect.objectContaining({ type: "alipay", money: "199.00", out_trade_no: valid.orderNo }),
    }));

    const stale = await makeOrder(superPlan.amount, new Date(Date.now() - 11 * 60_000), "wechat");
    expect(await expireUnpaidOrder(stale.id, { db })).toBe("cancelled");
    expect(await db.order.findUnique({ where: { id: stale.id } })).toMatchObject({ orderStatus: "cancelled" });
  }, 20_000);
});
