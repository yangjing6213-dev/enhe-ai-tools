import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  ensurePayment: vi.fn(),
  expireOrder: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: "local-qr-user" }) }));
vi.mock("@/lib/db", () => ({ prisma: { order: { findFirst: mocks.findFirst, findUnique: mocks.findUnique } } }));
vi.mock("@/lib/order-expiry", () => ({ expireUnpaidOrder: mocks.expireOrder }));
vi.mock("@/lib/zpay-orders", () => ({ ensureZpayPaymentForOrder: mocks.ensurePayment }));
vi.mock("@/components/zpay-payment-status-poller", () => ({
  ZpayPaymentStatusPoller: ({ awaitingQr }: { awaitingQr?: boolean }) => React.createElement("div", { "data-payment-poller": awaitingQr ? "preparing" : "waiting" }),
}));

import PayPage from "./page";

Object.assign(globalThis, { React });

const qrPayload = "weixin://wxpay/bizpayurl?pr=local-synthetic-order";
const imageUrl = "https://payment-image.example.test/cold-qr.png";

function pendingOrder(paymentMethod = "wechat", paymentTransaction: unknown = null) {
  return {
    id: "local-qr-order", userId: "local-qr-user", orderNo: "LOCAL-QR-ORDER",
    amount: "9.90", orderType: "seo_audit_credit", orderStatus: "pending_payment",
    paymentMethod, createdAt: new Date(), plan: null, tool: null,
    seoAuditOffer: { name: "Local isolated product" }, toolPurchase: null,
    seoAuditCredit: null, seoAuditSubscriptionOrder: null, paymentTransaction,
  };
}

function paymentView({ payload = qrPayload, image = imageUrl, type = "wxpay" }: { payload?: string | null; image?: string | null; type?: string } = {}) {
  return {
    transaction: { paymentType: type, status: "pending", providerTradeNo: null, qrCodeUrl: payload, qrImageUrl: image, payUrl: null, payUrl2: null },
    qrcodeUrl: payload, displayImageUrl: image, displayUrl: image ?? payload, payUrl: null,
  };
}

async function renderPaymentPage() {
  return renderToStaticMarkup(await PayPage({ params: Promise.resolve({ id: "local-qr-order" }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.headers.mockResolvedValue(new Headers());
  mocks.findFirst.mockResolvedValue(pendingOrder());
  mocks.ensurePayment.mockResolvedValue(paymentView());
});

describe("first order payment QR display", () => {
  it("returns the paid per-work order to its editor without offering a permanent download", async () => {
    mocks.findFirst.mockResolvedValue({
      ...pendingOrder(), orderType: "software_download", orderStatus: "activated", amount: "1.00",
      toolPriceSpecName: "单次生成分享链接", tool: { slug: "newyear-card", name: "AI 想对你说", type: "online" },
    });
    const html = await renderPaymentPage();
    expect(html).toContain('/online-tools/newyear-card?orderId=local-qr-order');
    expect(html).toContain("单次生成分享链接");
    expect(html).not.toContain("HTML");
    expect(html).not.toContain("#download-links");
    expect(mocks.ensurePayment).not.toHaveBeenCalled();
  });

  it("preserves a prior buyout without directing it to a single-use draft", async () => {
    mocks.findFirst.mockResolvedValue({
      ...pendingOrder(), orderType: "software_download", orderStatus: "activated", amount: "9.90",
      toolPriceSpecName: "买断（跨年+春节通用）", tool: { slug: "newyear-card", name: "AI 想对你说", type: "online" },
    });
    const html = await renderPaymentPage();
    expect(html).toContain('href="/online-tools/newyear-card"');
    expect(html).not.toContain("?orderId=");
    expect(html).not.toContain("单次生成");
  });

  it("waits for an existing in-flight payment instead of showing a QR generation error", async () => {
    mocks.ensurePayment.mockRejectedValue(new Error("ZPAY_PAYMENT_CREATION_IN_PROGRESS"));
    const html = await renderPaymentPage();
    expect(html).toContain("支付二维码生成中");
    expect(html).toContain('data-payment-poller="preparing"');
    expect(html).not.toContain("暂时无法生成支付二维码");
    expect(html).not.toContain("ZPAY_PAYMENT_CREATION_IN_PROGRESS");
  });

  it("shows the completed QR when the pending page is refreshed after creation finishes", async () => {
    mocks.ensurePayment.mockRejectedValueOnce(new Error("ZPAY_PAYMENT_CREATION_IN_PROGRESS")).mockResolvedValueOnce(paymentView());
    const pending = await renderPaymentPage();
    const ready = await renderPaymentPage();
    expect(pending).toContain('data-payment-poller="preparing"');
    expect(pending).not.toContain("<svg");
    expect(ready).toContain('aria-label="微信支付二维码"');
    expect(ready).toContain('data-payment-poller="waiting"');
  });

  it.each(["ZPAY_PAYMENT_CREATION_RECONCILIATION_REQUIRED", "ZPAY_PROVIDER_HTTP_ERROR"])("does not automatically retry a payment requiring attention: %s", async error => {
    mocks.ensurePayment.mockRejectedValue(new Error(error));
    const html = await renderPaymentPage();
    expect(html).not.toContain("data-payment-poller");
    expect(html).not.toContain("支付二维码生成中");
  });

  it.each([
    ["wechat", "wxpay", qrPayload, "微信支付二维码"],
    ["alipay", "alipay", "https://payment.example.test/local-checkout", "支付宝支付二维码"],
  ])("renders %s QR content in the first response without waiting for the remote image", async (method, type, payload, label) => {
    mocks.findFirst.mockResolvedValue(pendingOrder(method));
    mocks.ensurePayment.mockResolvedValue(paymentView({ type, payload }));

    const html = await renderPaymentPage();

    expect(html).toContain("<svg");
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).not.toContain(`src="${imageUrl}"`);
    expect(html).not.toContain(`>${payload}<`);
    expect(mocks.ensurePayment).toHaveBeenCalledWith({ orderId: "local-qr-order", userId: "local-qr-user", clientIp: "127.0.0.1" });
  });

  it.each([
    ["wechat", "wxpay", "Mozilla/5.0 (iPhone) Mobile Safari", "mobile", false],
    ["wechat", "wxpay", "Mozilla/5.0 Android Chrome/121 Mobile", "mobile", false],
    ["wechat", "wxpay", "Mozilla/5.0 (iPhone) Mobile MicroMessenger/8.0", "web", false],
    ["alipay", "alipay", "Mozilla/5.0 (iPhone) Mobile AlipayClient", "web", false],
    ["wechat", "wxpay", "Mozilla/5.0 (Windows NT 10.0)", "web", true],
  ] as const)("uses the correct cashier and preserves the QR for %s %s on %s", async (method, type, ua, choice, newTab) => {
    const view = paymentView({ type });
    const web = "https://checkout.example.test/web";
    const mobile = "https://checkout.example.test/mobile";
    mocks.headers.mockResolvedValue(new Headers({ "user-agent": ua }));
    mocks.findFirst.mockResolvedValue(pendingOrder(method));
    mocks.ensurePayment.mockResolvedValue({ ...view, payUrl: web, transaction: { ...view.transaction, payUrl: web, payUrl2: mobile } });
    const html = await renderPaymentPage();
    expect(html).toContain("<svg");
    const button = html.match(/<a [^>]*href="https:\/\/checkout\.example\.test\/(?:web|mobile)"[^>]*>/)?.[0];
    expect(button).toContain(`href="https://checkout.example.test/${choice}"`);
    expect(button?.includes('target="_blank"')).toBe(newTab);
    expect(button).toContain(`referrerPolicy="${choice === "mobile" ? "origin" : "no-referrer"}"`);
    expect(button).toContain(choice === "mobile" ? 'rel="nofollow noopener"' : 'rel="nofollow noopener noreferrer"');
    if (method === "wechat") expect(html).toContain("「完成」");
    if (newTab) expect(html).toContain("电脑");
    expect(mocks.ensurePayment).toHaveBeenCalledTimes(1);
  });

  it("renders a payload-only QR without an external image", async () => {
    mocks.ensurePayment.mockResolvedValue(paymentView({ image: null }));
    const html = await renderPaymentPage();
    expect(html).toContain("<svg");
    expect(html).not.toContain("暂无二维码图片");
  });

  it.each([null, "   ", "broken-link"])("keeps a usable WeChat cashier when the mobile link is unavailable: %j", async payUrl2 => {
    mocks.headers.mockResolvedValue(new Headers({ "user-agent": "iPhone Mobile" }));
    const view = paymentView();
    const web = "https://checkout.example.test/standard";
    mocks.ensurePayment.mockResolvedValue({ ...view, payUrl: web, transaction: { ...view.transaction, payUrl: web, payUrl2 } });
    const html = await renderPaymentPage();
    expect(html).toContain(`href="${web}"`);
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).toContain("微信支付二维码");
  });

  it("only suggests the QR when no separate cashier link was supplied", async () => {
    mocks.headers.mockResolvedValue(new Headers({ "user-agent": "iPhone Mobile" }));
    const html = await renderPaymentPage();
    expect(html).not.toContain("打开微信收银台");
    expect(html).toContain("微信支付二维码");
    expect(html).toContain("切回本页");
  });

  it("renders a WeChat HTTPS payment payload without depending on the gateway image", async () => {
    mocks.ensurePayment.mockResolvedValue(paymentView({ payload: "https://payment.example.test/local-wechat-checkout" }));
    const html = await renderPaymentPage();
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="微信支付二维码"');
    expect(html).not.toContain(`src="${imageUrl}"`);
  });

  it("eagerly loads the existing image fallback when the provider has no QR payload", async () => {
    mocks.ensurePayment.mockResolvedValue(paymentView({ payload: null }));
    const html = await renderPaymentPage();
    expect(html).toContain(`src="${imageUrl}"`);
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain("<svg");
  });

  it("uses the image fallback when the provider's QR payload contains only whitespace", async () => {
    mocks.ensurePayment.mockResolvedValue(paymentView({ payload: "   " }));
    const html = await renderPaymentPage();
    expect(html).toContain(`src="${imageUrl}"`);
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain("<svg");
  });

  it.each(["cancelled", "refunded"])("does not show a stale QR or create a payment for a %s order", async status => {
    const view = paymentView();
    mocks.findFirst.mockResolvedValue({ ...pendingOrder("wechat", view.transaction), orderStatus: status });
    const html = await renderPaymentPage();
    expect(html).not.toContain('aria-label="微信支付二维码"');
    expect(html).not.toContain(`src="${imageUrl}"`);
    expect(mocks.ensurePayment).not.toHaveBeenCalled();
  });

  it("shows the same QR on first entry and after the persisted transaction is reloaded", async () => {
    const view = paymentView();
    mocks.findFirst.mockResolvedValueOnce(pendingOrder()).mockResolvedValueOnce(pendingOrder("wechat", view.transaction));
    const initial = await renderPaymentPage();
    const reloaded = await renderPaymentPage();
    const initialSvg = initial.match(/<svg\b[\s\S]*?<\/svg>/u)?.[0];
    expect(initialSvg).toBeTruthy();
    expect(reloaded.match(/<svg\b[\s\S]*?<\/svg>/u)?.[0]).toBe(initialSvg);
  });
});
