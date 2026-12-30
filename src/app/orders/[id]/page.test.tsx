import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserOrderCard, type UserOrder } from "@/components/user-order-card";
import OrderDetailPage from "./page";

const mock = vi.hoisted(() => ({ findFirst: vi.fn(), downloads: vi.fn(), deliveries: vi.fn() }));
vi.mock("@/lib/order-delivery-service", () => ({ getOrderDeliveries: mock.deliveries }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: "buyer" }) }));
vi.mock("@/lib/db", () => ({ prisma: {
  order: { findFirst: mock.findFirst },
  downloadLog: { count: mock.downloads },
  toolUsageLog: { count: async () => 0 }
} }));
vi.mock("@/app/actions", () => ({
  createRefundRequestAction: vi.fn(), submitOrderReceiptAction: vi.fn(), cancelOrderAction: vi.fn()
}));

Object.assign(globalThis, { React });
const order = {
  id: "local-order", userId: "buyer", orderNo: "LOCAL-ORDER", amount: "9.90",
  orderStatus: "activated", orderType: "software_download", createdAt: new Date(), activatedAt: new Date(),
  paymentMethod: "wechat", paymentProof: null, paymentTransaction: null, toolId: "tool",
  tool: { name: "Local tool" }, plan: null, refundRecords: [], deliveries: []
};
async function page(overrides = {}) {
  mock.findFirst.mockResolvedValue({ ...order, ...overrides });
  return renderToStaticMarkup(await OrderDetailPage({
    params: Promise.resolve({ id: order.id }), searchParams: Promise.resolve({})
  }));
}

beforeEach(() => { vi.clearAllMocks(); mock.downloads.mockResolvedValue(0); mock.deliveries.mockResolvedValue([]); });

describe("customer order after-sales", () => {
  it("links from order cards to a visible refund section before optional receipt fields", async () => {
    for (const locale of ["zh", "en"] as const) {
      expect(renderToStaticMarkup(<UserOrderCard order={order as unknown as UserOrder} locale={locale} />))
        .toContain('href="/orders/local-order#refund"');
    }
    const html = await page();
    expect(mock.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: order.id, userId: "buyer" } }));
    expect(html).toContain('id="refund"');
    expect(html.indexOf('id="refund"')).toBeLessThan(html.indexOf("用户回执"));
    expect(html).toContain("申请退款");
    expect(html).toContain('name="reason"');
    expect(html).toContain('name="refundReceiverQr"');
  });

  it("renders private delivery text and links without interpreting markup", async () => {
    mock.deliveries.mockResolvedValue([{
      id: "delivery-test", createdAt: new Date(), message: "说明<script>unsafe</script>",
      attachments: [{ id: "file-test", fileName: "交付.txt", mimeType: "application/octet-stream", fileSize: 10 }]
    }]);
    const html = await page();
    expect(html).toContain('id="delivery-test"');
    expect(html).toContain("说明&lt;script&gt;");
    expect(html).toContain("/api/order-deliveries/delivery-test/file-test?download=1");
  });

  it("explains a consumed benefit and keeps a route to human support", async () => {
    mock.downloads.mockResolvedValue(1);
    const html = await page();
    expect(html).toContain("订单权益已经使用");
    expect(html).toContain('href="/contact"');
    expect(html).not.toContain('name="refundReceiverQr"');
  });

  it.each([
    ["pending_payment", {}, "尚未完成付款"],
    ["paid", { amount: "0" }, "没有可退金额"],
    ["paid", { paymentTransaction: { refundState: "dispatching" } }, "退款处理中"],
    ["activated", { refundRecords: [{ id: "old", status: "rejected", reason: "已使用", amount: "9.90", createdAt: new Date() }] }, "已驳回"],
    ["paid", { paymentTransaction: { status: "refunded" } }, "已退款"],
    ["refunded", {}, "已退款"]
  ] as const)("reports %s without showing a duplicate or ineligible request", async (orderStatus, patch, message) => {
    const html = await page({ ...patch, orderStatus });
    expect(html).toContain(message);
    expect(html).not.toContain('name="refundReceiverQr"');
  });
});
