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
  mocks.fetch.mockReset().mockImplementation(async () => Response.json({ orderStatus: "pending_payment", unlocked: false, paymentEntryReady: false }));
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    setTimeout, clearTimeout,
    location: { href: "https://enhe.test/orders/local-pending-qr/pay", replace: vi.fn() },
  }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  cleanup = undefined;
});

afterEach(() => {
  cleanup?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("payment QR creation status polling", () => {
  it.each(["focus", "visibilitychange", "pageshow", "online"])("rechecks on %s without waiting for a suspended timer", async event => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true, orderStatus: "activated" }));
    mount(false);
    const target = event === "visibilitychange" ? document : window;
    target.dispatchEvent(new Event(event));
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(10);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/orders/local-pending-qr?paid=success");
    window.dispatchEvent(new Event("pageshow"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    assertOnlyStatusReads();
  });

  it("abandons a frozen read on hide and ignores its stale result after returning from the wallet", async () => {
    let resolve!: (response: Response) => void;
    mocks.fetch.mockReturnValueOnce(new Promise<Response>(done => { resolve = done; }));
    mount(false);
    await vi.advanceTimersByTimeAsync(2000);
    Object.assign(document, { visibilityState: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true, orderStatus: "activated" }));
    Object.assign(document, { visibilityState: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(50);
    resolve(Response.json({ unlocked: false, orderStatus: "cancelled" }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/orders/local-pending-qr?paid=success");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it("falls back to fresh reads after a stalled request and ignores resume events after unmount", async () => {
    mocks.fetch.mockImplementationOnce((_url, init) => new Promise<Response>((_, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true }));
    mount(false);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    cleanup?.();
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])("recovers when the webview does not settle a stalled read (AbortController present: %s)", async supported => {
    const paid = Response.json({ orderStatus: "activated", unlocked: true });
    if (!supported) vi.stubGlobal("AbortController", undefined);
    mocks.fetch.mockImplementationOnce(() => new Promise(() => {}));
    mocks.fetch.mockResolvedValueOnce(paid);
    mount(false);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/orders/local-pending-qr?paid=success");
    assertOnlyStatusReads();
  });

  it("does not navigate to a paid item when a cancelled order has an old purchase", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true, orderStatus: "cancelled" }));
    mount(false, "/software/example#download-links");
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("uses the order detail as the login destination if the original session expired", async () => {
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
    mount(false);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/login?returnTo=%2Forders%2Flocal-pending-qr");
    assertOnlyStatusReads();
  });

  it.each([true, false])("only falls back to document navigation if the payment page is still open: %s", async stuck => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ unlocked: true }));
    mount(false, "/software/local-product#download-links");
    await vi.advanceTimersByTimeAsync(2100);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/software/local-product#download-links");
    expect(window.location.replace).not.toHaveBeenCalled();
    if (!stuck) window.location.href = "https://enhe.test/user";
    await vi.advanceTimersByTimeAsync(6000);
    if (stuck) expect(window.location.replace).toHaveBeenCalledExactlyOnceWith("/software/local-product#download-links");
    else expect(window.location.replace).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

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
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(20000);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("returns to a fresh payment check when the wallet closes before the confirmation arrives", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ orderStatus: "pending_payment", unlocked: false }))
      .mockResolvedValueOnce(Response.json({ orderStatus: "activated", unlocked: true }));
    mount(false);
    window.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mocks.fetch).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("pageshow"));
    await vi.advanceTimersByTimeAsync(100);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.replace).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/orders/local-pending-qr?paid=success");
    assertOnlyStatusReads();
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
