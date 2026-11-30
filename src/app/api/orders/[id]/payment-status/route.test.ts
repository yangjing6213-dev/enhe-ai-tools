import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), findFirst: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/db", () => ({ prisma: { order: { findFirst: mocks.findFirst } } }));

import { GET } from "./route";

const now = new Date("2026-11-30T12:00:00Z");
const qrPayload = "https://payment.example.test/private-synthetic-qr";
const qrImage = "https://payment-image.example.test/private-synthetic-image.png";

function order(overrides: Record<string, unknown> = {}) {
  return {
    orderStatus: "pending_payment",
    createdAt: new Date(now.getTime() - 1_000),
    toolPurchase: null,
    paymentTransaction: {
      status: "pending", qrCodeUrl: null, qrImageUrl: null,
      rawResponse: { creationState: "dispatching" },
    },
    ...overrides,
  };
}

function request() {
  return GET(new Request("https://site.example.test/api/orders/local-order/payment-status"), {
    params: Promise.resolve({ id: "local-order" }),
  });
}

describe("read-only order QR readiness", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.user.mockResolvedValue({ id: "local-user" });
    mocks.findFirst.mockResolvedValue(order());
  });
  afterEach(() => vi.useRealTimers());

  it("reports a placeholder as preparing and its committed QR as ready on the next read", async () => {
    mocks.findFirst.mockResolvedValueOnce(order()).mockResolvedValueOnce(order({
      paymentTransaction: { status: "pending", qrCodeUrl: qrPayload, qrImageUrl: qrImage, rawResponse: { creationState: "created" } },
    }));

    const preparing = await request();
    expect(await preparing.json()).toMatchObject({ paymentEntryReady: false, paymentEntryNeedsAttention: false });
    const ready = await request();
    expect(await ready.json()).toMatchObject({ paymentEntryReady: true, paymentEntryNeedsAttention: false });
    expect(ready.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "local-order", userId: "local-user" },
      include: { toolPurchase: true, paymentTransaction: true },
    });
    expect(mocks.findFirst).toHaveBeenCalledTimes(2);
  });

  it.each([
    { qrCodeUrl: qrPayload, qrImageUrl: null },
    { qrCodeUrl: null, qrImageUrl: qrImage },
  ])("accepts either non-empty QR source: %j", async sources => {
    mocks.findFirst.mockResolvedValue(order({ paymentTransaction: { status: "pending", ...sources, rawResponse: { creationState: "created" } } }));
    expect(await (await request()).json()).toMatchObject({ paymentEntryReady: true, paymentEntryNeedsAttention: false });
  });

  it.each([
    null,
    { status: "pending", qrCodeUrl: " \t", qrImageUrl: "\n", rawResponse: { creationState: "dispatching" } },
    { status: "pending", qrCodeUrl: null, qrImageUrl: null, payUrl: "https://payment.example.test/checkout" },
  ])("does not announce a QR before an actual QR source exists: %j", async transaction => {
    mocks.findFirst.mockResolvedValue(order({ paymentTransaction: transaction }));
    expect(await (await request()).json()).toMatchObject({ paymentEntryReady: false, paymentEntryNeedsAttention: false });
  });

  it.each([
    { status: "failed", rawResponse: { creationState: "failed" } },
    { status: "pending", rawResponse: { creationState: "ambiguous" } },
    { status: "pending", qrCodeUrl: qrPayload, rawResponse: { creationState: "ambiguous" } },
  ])("requests presentation refresh for a rejected or ambiguous attempt: %j", async transaction => {
    mocks.findFirst.mockResolvedValue(order({ paymentTransaction: transaction }));
    expect(await (await request()).json()).toMatchObject({ paymentEntryReady: false, paymentEntryNeedsAttention: true });
  });

  it.each([
    { rawResponse: null }, { rawResponse: [] }, { rawResponse: [{ creationState: "ambiguous" }] },
    { rawResponse: "ambiguous" }, { rawResponse: { creationState: "dispatching" } },
  ])("does not treat malformed or preparing metadata as a failure: %j", async ({ rawResponse }) => {
    mocks.findFirst.mockResolvedValue(order({ paymentTransaction: { status: "pending", rawResponse } }));
    expect(await (await request()).json()).toMatchObject({ paymentEntryReady: false, paymentEntryNeedsAttention: false });
  });

  it.each(["cancelled", "refunded", "paid", "activated"])("never announces QR readiness for a %s order", async orderStatus => {
    mocks.findFirst.mockResolvedValue(order({ orderStatus, paymentTransaction: { status: "pending", qrCodeUrl: qrPayload, rawResponse: { creationState: "ambiguous" } } }));
    expect(await (await request()).json()).toMatchObject({
      orderStatus, paymentEntryReady: false, paymentEntryNeedsAttention: false,
      unlocked: orderStatus === "paid" || orderStatus === "activated",
    });
  });

  it("keeps an expired pending order unpayable even when QR data or an error exists", async () => {
    mocks.findFirst.mockResolvedValue(order({
      createdAt: new Date(now.getTime() - 600_000),
      paymentTransaction: { status: "pending", qrCodeUrl: qrPayload, rawResponse: { creationState: "ambiguous" } },
    }));
    expect(await (await request()).json()).toMatchObject({ paymentExpired: true, paymentEntryReady: false, paymentEntryNeedsAttention: false });
  });

  it.each(["paid", "refunded"])("does not reuse a QR from a %s transaction", async status => {
    mocks.findFirst.mockResolvedValue(order({ paymentTransaction: { status, qrCodeUrl: qrPayload, rawResponse: { creationState: "created" } } }));
    expect(await (await request()).json()).toMatchObject({ paymentEntryReady: false, paymentEntryNeedsAttention: false });
  });

  it("keeps QR values, provider metadata and payment identifiers out of the response", async () => {
    mocks.findFirst.mockResolvedValue(order({
      paymentTransaction: { status: "pending", qrCodeUrl: qrPayload, qrImageUrl: qrImage, providerTradeNo: "private-provider-id", rawResponse: { creationState: "created", secret: "private-metadata" } },
    }));
    const response = await request();
    const data = await response.json();
    expect(Object.keys(data).sort()).toEqual(["orderStatus", "paymentStatus", "paymentExpired", "unlocked", "paymentEntryReady", "paymentEntryNeedsAttention"].sort());
    expect(JSON.stringify(data)).not.toMatch(/private-synthetic|private-provider|private-metadata/u);
  });

  it("requires authentication before reading an order", async () => {
    mocks.user.mockResolvedValue(null);
    const response = await request();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("returns a private 404 for an unavailable or other-user order", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await request();
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.findFirst).toHaveBeenCalledExactlyOnceWith({ where: { id: "local-order", userId: "local-user" }, include: { toolPurchase: true, paymentTransaction: true } });
  });
});
