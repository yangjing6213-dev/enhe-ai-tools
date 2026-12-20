import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRefundRecordForAdmin, prepareRefundExecutionForAdmin, rejectRefundRecordForAdmin,
  updateOrderForAdmin, type AdminOrderMutationDb,
} from "@/lib/admin-order-mutations";

vi.mock("@/lib/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-transaction-notifications", () => ({ notifyAdminTransaction: notify }));

describe("admin payment and download counters", () => {
  const tx = {
    $queryRaw: vi.fn(),
    order: { findUnique: vi.fn(), update: vi.fn() },
    orderRefundRecord: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    toolPurchase: { findUnique: vi.fn() },
    tool: { update: vi.fn() },
    adminAuditLog: { create: vi.fn() },
  };
  const db = { $transaction: async (callback: (transaction: typeof tx) => unknown) => callback(tx) } as unknown as AdminOrderMutationDb;
  const input = {
    db, orderId: "order-1", adminId: "admin-1", amount: 5, paymentMethod: "wechat" as const,
    orderStatus: "paid" as const, auditContext: { ip: null, userAgent: null },
  };
  beforeEach(() => {
    vi.clearAllMocks();
    tx.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });
    tx.order.findUnique.mockResolvedValue({
      id: input.orderId, toolId: "tool-1", orderType: "software_download", amount: 5,
      orderStatus: "pending_review", paymentMethod: "wechat", paidAt: null, activatedAt: null, isTestData: false,
      paymentTransaction: null, refundRecords: [],
    });
    tx.order.update.mockImplementation(({ data }) => ({ id: input.orderId, ...data }));
  });

  it("records a payment without incrementing a product download count", async () => {
    await updateOrderForAdmin(input);
    expect(tx.order.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ paidAt: expect.any(Date), orderStatus: "paid" })
    }));
    expect(tx.tool.update).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(tx, input.orderId, "updated", { occurrence: "audit-1" });
  });

  it("does not announce a no-op save but reports changes to amount and method", async () => {
    const pending = { ...input, orderStatus: "pending_review" as const };
    await updateOrderForAdmin(pending);
    expect(notify).not.toHaveBeenCalled();
    await updateOrderForAdmin({ ...pending, amount: 10 });
    tx.adminAuditLog.create.mockResolvedValueOnce({ id: "audit-2" });
    await updateOrderForAdmin({ ...pending, paymentMethod: "alipay" });
    expect(notify.mock.calls).toEqual([
      [tx, input.orderId, "updated", { occurrence: "audit-1" }],
      [tx, input.orderId, "updated", { occurrence: "audit-2" }],
    ]);
  });

  it.each([
    ["refund_completed", prepareRefundExecutionForAdmin],
    ["refund_rejected", rejectRefundRecordForAdmin],
  ] as const)("announces a manual refund request and %s in the owning transaction", async (event, decide) => {
    const order = { ...await tx.order.findUnique(), orderStatus: "paid", userId: "customer-1" };
    tx.order.findUnique.mockResolvedValueOnce(order);
    tx.orderRefundRecord.create.mockResolvedValue({ id: "refund-1" });
    const params = { ...input, note: null, refundProofImage: null };
    await createRefundRecordForAdmin({ ...params, reason: "test", requestedStatus: "pending", refundReceiverQr: null });
    tx.$queryRaw.mockResolvedValue([{ id: order.id }]);
    tx.orderRefundRecord.findUnique.mockResolvedValue({
      id: "refund-1", status: "pending", amount: new Prisma.Decimal(5), orderId: order.id, order,
    });
    await decide({ ...params, refundId: "refund-1" });
    expect(notify.mock.calls).toEqual([
      [tx, input.orderId, "refund_requested", { refundId: "refund-1" }],
      [tx, input.orderId, event, { refundId: "refund-1" }],
    ]);
  });

  it("does not count pending or rejected orders", async () => {
    await updateOrderForAdmin({ ...input, orderStatus: "rejected" });
    expect(tx.tool.update).not.toHaveBeenCalled();
  });

  it("keeps download counts unchanged for the first payment on a cancelled order", async () => {
    const originalOrder = await tx.order.findUnique();
    tx.order.findUnique.mockResolvedValue({ ...originalOrder, orderStatus: "cancelled" });
    await updateOrderForAdmin(input);
    expect(tx.tool.update).not.toHaveBeenCalled();
  });

  it("does not recount a cancelled order that already has a payment timestamp", async () => {
    const originalOrder = await tx.order.findUnique();
    tx.order.findUnique.mockResolvedValue({ ...originalOrder, orderStatus: "cancelled", paidAt: new Date("2026-10-25T00:00:00Z") });
    await updateOrderForAdmin(input);
    expect(tx.tool.update).not.toHaveBeenCalled();
  });

  it("uses the amount confirmed by the administrator for the first payment", async () => {
    const originalOrder = await tx.order.findUnique();
    tx.order.findUnique.mockResolvedValue({ ...originalOrder, amount: 0 });
    await updateOrderForAdmin(input);
    expect(tx.tool.update).not.toHaveBeenCalled();
  });
});
