import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), vip: vi.fn(), legacyPurchase: vi.fn(), notify: vi.fn(), email: vi.fn(), track: vi.fn(),
  tx: {
    $queryRaw: vi.fn(), tool: { findFirst: vi.fn() },
    order: { findFirst: vi.fn(), create: vi.fn(), count: vi.fn() },
    adminAuditLog: { findMany: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/db", () => ({ prisma: { toolPurchase: { findFirst: mocks.legacyPurchase }, $transaction: (fn: (tx: typeof mocks.tx) => unknown) => fn(mocks.tx) } }));
vi.mock("@/lib/admin-email-notifications", () => ({ sendNewOrderAdminEmail: mocks.email }));
vi.mock("@/lib/admin-transaction-notifications", () => ({ notifyAdminTransaction: mocks.notify }));
vi.mock("@/lib/analytics", () => ({ trackAnalyticsEvent: mocks.track }));
vi.mock("@/lib/membership", () => ({ userHasVip: mocks.vip, lockSoftwareEntitlement: vi.fn() }));

import { POST as checkout } from "./checkout/route";
import { canExport, hasFreeAccess, isWordsOrigin } from "@/lib/words-2027/orders";

const digest = "7".repeat(64);
const orderId = "order-one";
const tx = mocks.tx;
const checkoutBody = { digest, paymentMethod: "wechat" };
const paid = {
  id: orderId, userId: "buyer", orderType: "software_download", toolId: "words",
  tool: { slug: "newyear-card" }, toolPriceSpecName: "单次生成分享链接", amount: "1.00", isTestData: false,
  orderStatus: "activated", paidAt: new Date(), activatedAt: new Date(),
  paymentTransaction: { status: "paid", amount: "1.00", refundState: null, refundedAt: null },
  refundRecords: [],
};

function post(body: unknown, origin = "https://local.test") {
  return new Request("https://local.test/api/words-2027", {
    method: "POST", body: JSON.stringify(body), headers: { origin, "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "buyer" });
  mocks.vip.mockResolvedValue(false);
  mocks.legacyPurchase.mockResolvedValue(null);
  tx.$queryRaw.mockResolvedValue([{ id: orderId }]);
  tx.tool.findFirst.mockResolvedValue({ id: "words", priceSpecs: [{ id: "spec", price: 2, name: "单次生成分享链接" }] });
  tx.order.create.mockResolvedValue({ id: orderId });
  tx.order.count.mockResolvedValue(0);
  tx.adminAuditLog.findMany.mockResolvedValue([{ metadata: { orderId } }]);
  tx.order.findFirst.mockResolvedValue(paid);
});

describe("Words sharing checkout and access", () => {
  it("accepts only known origins for both checkout and sharing", () => {
    expect(isWordsOrigin(post({}))).toBe(true);
    expect(isWordsOrigin(post({}, "https://untrusted.invalid"))).toBe(false);
    expect(isWordsOrigin(new Request("https://local.test"))).toBe(false);
  });

  it("rejects forged prices, unknown channels, malformed digests and cross-site requests", async () => {
    expect((await checkout(post({ ...checkoutBody, amount: 0 }))).status).toBe(400);
    expect((await checkout(post({ digest, paymentMethod: "cash" }))).status).toBe(400);
    expect((await checkout(post({ ...checkoutBody, digest: "bad" }))).status).toBe(400);
    expect((await checkout(post(checkoutBody, "https://untrusted.invalid"))).status).toBe(403);
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("requires an active login", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await checkout(post(checkoutBody))).status).toBe(401);
    expect(mocks.vip).not.toHaveBeenCalled();
  });

  it.each(["wechat", "alipay"])("binds the %s order at the server price without retaining draft contents", async paymentMethod => {
    tx.adminAuditLog.findMany.mockResolvedValue([]);
    const response = await checkout(post({ ...checkoutBody, paymentMethod }));
    expect(await response.json()).toEqual({ orderId, url: "/orders/order-one/pay" });
    expect(tx.order.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: "buyer", toolId: "words", toolPriceSpecName: "单次生成分享链接", amount: 2, paymentMethod, orderStatus: "pending_payment",
      }),
    }));
    const binding = tx.adminAuditLog.create.mock.calls[0][0].data;
    expect(binding.metadata).toEqual({ orderId });
    expect(binding.targetId).toMatch(/^[a-f0-9]{64}$/);
    expect(binding.targetId).not.toBe(digest);
    expect(mocks.notify).toHaveBeenCalledWith(tx, orderId, "created");
    expect(mocks.email).toHaveBeenCalledWith(orderId);
  });

  it.each(["1.00", "2.00"])("resumes the original %s order without billing the same work again", async amount => {
    tx.order.findFirst.mockResolvedValueOnce({
      ...paid, amount, orderStatus: "pending_payment", createdAt: new Date(), paymentMethod: "wechat",
      paymentTransaction: null, activatedAt: null, paidAt: null,
    }).mockResolvedValueOnce({
      ...paid, amount, paymentTransaction: { ...paid.paymentTransaction, amount },
    });
    expect(await (await checkout(post(checkoutBody))).json()).toEqual({ orderId, url: "/orders/order-one/pay" });
    expect(await (await checkout(post(checkoutBody))).json()).toEqual({
      orderId, url: "/online-tools/newyear-card?orderId=order-one",
    });
    expect(tx.order.create).not.toHaveBeenCalled();
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it("does not replace an unresolved payment when its local deadline passes", async () => {
    tx.order.findFirst.mockResolvedValue({
      ...paid, orderStatus: "pending_payment", createdAt: new Date(0), paymentMethod: "wechat",
      paymentTransaction: { status: "pending" }, activatedAt: null, paidAt: null,
    });
    expect(await (await checkout(post(checkoutBody))).json()).toEqual({ orderId, url: "/orders/order-one/pay" });
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("does not issue orders for an unconfigured price or excessive requests", async () => {
    tx.adminAuditLog.findMany.mockResolvedValue([]);
    tx.tool.findFirst.mockResolvedValueOnce({ id: "words", priceSpecs: [{ id: "spec", price: 9.9 }] });
    expect((await checkout(post(checkoutBody))).status).toBe(503);
    tx.tool.findFirst.mockResolvedValueOnce({ id: "words", priceSpecs: [{ id: "spec", price: 1, name: "单次生成分享链接" }] });
    expect((await checkout(post(checkoutBody))).status).toBe(503);
    tx.order.count.mockResolvedValue(10);
    expect((await checkout(post(checkoutBody))).status).toBe(429);
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("gives an active member free access without issuing an order", async () => {
    mocks.vip.mockResolvedValue(true);
    expect(await (await checkout(post(checkoutBody))).json()).toEqual({ free: true });
    expect(mocks.vip).toHaveBeenCalledWith("buyer");
    expect(mocks.legacyPurchase).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("honours an existing paid buyout and refuses a refunded or single-use record", async () => {
    const legacy = {
      ...paid, toolPriceSpecName: "买断（跨年+春节通用）", amount: "9.90",
      paymentTransaction: { ...paid.paymentTransaction, amount: "9.90" },
    };
    mocks.legacyPurchase.mockResolvedValue({ toolId: "words", order: legacy });
    expect(await (await checkout(post(checkoutBody))).json()).toEqual({ free: true });
    expect(tx.order.create).not.toHaveBeenCalled();
    for (const order of [paid, { ...legacy, refundRecords: [{ status: "pending" }] },
      { ...legacy, orderStatus: "refunded" }, { ...legacy, userId: "someone-else" }]) {
      mocks.legacyPurchase.mockResolvedValue({ toolId: "words", order });
      expect(await hasFreeAccess("buyer")).toBe(false);
    }
  });

  it("requires the single-use specification as well as the amount", async () => {
    tx.adminAuditLog.findMany.mockResolvedValue([]);
    tx.tool.findFirst.mockResolvedValue({ id: "words", priceSpecs: [{ id: "other", price: 2, name: "其他服务" }] });
    expect((await checkout(post(checkoutBody))).status).toBe(503);
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it.each([
    { orderStatus: "pending_payment" }, { orderStatus: "refunded" }, { userId: "other-user" },
    { tool: { slug: "other" } }, { toolPriceSpecName: "买断（跨年+春节通用）" }, { amount: "0.01" }, { paymentTransaction: null },
    { paymentTransaction: { ...paid.paymentTransaction, amount: "2" } },
    { amount: "2.00", paymentTransaction: { ...paid.paymentTransaction, amount: "1.00" } },
    { amount: "0.01", paymentTransaction: { ...paid.paymentTransaction, amount: "0.01" } },
    { paymentTransaction: { ...paid.paymentTransaction, refundState: "requested" } },
    { refundRecords: [{ status: "pending" }] }, { refundRecords: [{ status: "completed" }] },
    { isTestData: true },
  ])("rejects mismatched, unpaid and refunding orders (%j)", async changes => {
    expect(canExport({ ...paid, ...changes } as never, "buyer")).toBe(false);
  });
});
