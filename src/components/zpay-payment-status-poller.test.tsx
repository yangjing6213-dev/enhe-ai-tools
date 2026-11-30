import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Effect = () => void | (() => void);
const mocks = vi.hoisted(() => ({
  effects: [] as Effect[],
  setMessage: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof React>();
  return {
    ...actual,
    useEffect: (effect: Effect) => { mocks.effects.push(effect); },
    useState: (initial: string | (() => string)) => [typeof initial === "function" ? initial() : initial, mocks.setMessage],
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }) }));

import { ZpayPaymentStatusPoller } from "./zpay-payment-status-poller";

Object.assign(globalThis, { React });
let cleanup: (() => void) | undefined;

function mount(awaitingQr = true, toolHref?: string) {
  const element = ZpayPaymentStatusPoller({ orderId: "local-pending-qr", awaitingQr, toolHref });
  cleanup = mocks.effects.at(-1)?.() || undefined;
  return element;
}

function assertOnlyStatusReads() {
  for (const [url, options] of mocks.fetch.mock.calls) {
    expect(url).toBe("/api/orders/local-pending-qr/payment-status");
    expect(options.cache).toBe("no-store");
    expect(options.method ?? "GET").toBe("GET");
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.effects.length = 0;
  mocks.fetch.mockImplementation(async () => Response.json({ orderStatus: "pending_payment", unlocked: false, paymentEntryReady: false }));
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("window", { setTimeout, clearTimeout });
  cleanup = undefined;
});

afterEach(() => {
  cleanup?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("payment QR creation status polling", () => {
  it("shows that the QR is still being generated instead of waiting for a payment", () => {
    expect(mount().props.children).toBe("正在生成支付二维码，生成后会自动显示。");
  });

  it("refreshes once when a previously pending QR becomes ready using status GET requests only", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: false, paymentEntryReady: false }))
      .mockResolvedValueOnce(Response.json({ unlocked: false, paymentEntryReady: true }));
    mount();
    await vi.advanceTimersByTimeAsync(2000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.setMessage).toHaveBeenLastCalledWith("正在生成支付二维码，生成后会自动显示。");
    await vi.advanceTimersByTimeAsync(3000);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15000);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.replace).not.toHaveBeenCalled();
    assertOnlyStatusReads();
  });

  it("refreshes once when creation needs attention so the page can show the current safe error", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: false, paymentEntryNeedsAttention: true }));
    mount();
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.replace).not.toHaveBeenCalled();
    assertOnlyStatusReads();
  });

  it("keeps ordinary payment polling unchanged when QR creation polling is not requested", async () => {
    mocks.fetch.mockImplementation(async () => Response.json({ unlocked: false, paymentEntryReady: true, paymentEntryNeedsAttention: true }));
    expect(mount(false).props.children).toBe("正在等待支付结果，请保持页面打开。");
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    assertOnlyStatusReads();
  });

  it("prioritizes successful payment navigation over QR creation readiness", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true, paymentEntryReady: true, paymentEntryNeedsAttention: true }));
    mount(true, "/software/local-product#download-links");
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/software/local-product#download-links");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { orderStatus: "cancelled" },
    { orderStatus: "refunded" },
    { orderStatus: "pending_payment", paymentExpired: true },
  ])("closes the payment entry before considering QR readiness: $orderStatus", async terminal => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ ...terminal, unlocked: false, paymentEntryReady: true, paymentEntryNeedsAttention: true }));
    mount();
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.setMessage).toHaveBeenLastCalledWith("当前付款入口已关闭，正在更新订单状态。");
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("does not request or navigate after the component is unmounted", async () => {
    mount();
    cleanup?.();
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("ignores an in-flight readiness response after unmount", async () => {
    let resolve!: (response: Response) => void;
    mocks.fetch.mockReturnValueOnce(new Promise<Response>(done => { resolve = done; }));
    mount();
    await vi.advanceTimersByTimeAsync(2000);
    cleanup?.();
    resolve(Response.json({ unlocked: false, paymentEntryReady: true }));
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.setMessage).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
});
