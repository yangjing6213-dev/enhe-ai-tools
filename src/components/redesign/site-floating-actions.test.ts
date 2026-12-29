import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchUnreadStatus } from "@/lib/watch-unread-status";

const root = resolve(__dirname, "../../..");

describe("mobile shared floating actions", () => {
  it("keeps orders, inbox, and support under one mobile launcher and avoids headings and filters", () => {
    const source = readFileSync(resolve(root, "src/components/redesign/site-floating-actions.tsx"), "utf8");
    const support = readFileSync(resolve(root, "src/components/customer-support-widget.tsx"), "utf8");
    const styles = readFileSync(resolve(root, "src/styles/redesign/site-refresh.css"), "utf8");
    expect(source).toContain('data-mobile-only="true"');
    expect(source).toContain('window.dispatchEvent(new CustomEvent("enhe:open-support"');
    expect(source).toContain("getSupportLauncherOffset");
    expect(source).toContain(".tool-detail-page h1, .tool-detail-page h2, .tool-detail-page h3");
    expect(source).toContain(".filter-surface input");
    expect(source).toContain(".redesign-footer a");
    expect(source).toContain(".redesign-home-cta");
    expect(support).toContain('window.addEventListener("enhe:open-support"');
    expect(support).toContain("returnFocusTarget");
    expect(styles).toContain(".site-floating-mobile-launcher");
    expect(styles).toContain(".customer-support-widget[data-support-open=\"false\"]");
    expect(styles).toContain(".redesign-mobile-drawer:not([aria-hidden=\"true\"])");
  });
});

describe("signed-in unread badge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function browser() {
    vi.useFakeTimers();
    const tab = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
    const browserWindow = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
    const request = vi.fn();
    vi.stubGlobal("document", tab);
    vi.stubGlobal("window", browserWindow);
    vi.stubGlobal("fetch", request);
    return { tab, browserWindow, request };
  }

  it("refreshes pending reviews separately from transaction unread status and clears both after loss of access", async () => {
    const { browserWindow, request } = browser();
    const unread = vi.fn();
    const reviews = vi.fn();
    request.mockResolvedValueOnce(Response.json({ hasUnread: false, refresh: true, pendingComments: 3 }))
      .mockResolvedValueOnce(Response.json({ hasUnread: true, refresh: true, pendingComments: 1 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const stop = watchUnreadStatus(unread, undefined, "admin", reviews);
    await vi.advanceTimersByTimeAsync(10);
    expect(request).toHaveBeenCalledWith("/api/user/notifications/unread-status?scope=admin", { cache: "no-store" });
    expect(reviews).toHaveBeenLastCalledWith(3);
    expect(unread).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reviews).toHaveBeenLastCalledWith(1);
    expect(unread).toHaveBeenLastCalledWith(true);
    browserWindow.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(reviews).toHaveBeenLastCalledWith(0);
    expect(unread).toHaveBeenLastCalledWith(false);
    expect(request).toHaveBeenCalledTimes(3);
    stop();
  });

  it("checks ordinary accounts just once", async () => {
    const { browserWindow, request } = browser();
    request.mockResolvedValueOnce(Response.json({ hasUnread: false }));
    const stop = watchUnreadStatus(vi.fn(), vi.fn());
    await vi.advanceTimersByTimeAsync(120_000);
    browserWindow.dispatchEvent(new Event("focus"));
    expect(request).toHaveBeenCalledTimes(1);
    stop();
  });

  it("retries an initial network failure on the timer and stops when the session expires", async () => {
    const { browserWindow, request } = browser();
    const unread = vi.fn();
    const clear = vi.fn();
    request.mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ hasUnread: true, refresh: true }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const stop = watchUnreadStatus(unread, clear);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(unread).toHaveBeenLastCalledWith(true);
    await vi.advanceTimersByTimeAsync(120_000);
    browserWindow.dispatchEvent(new Event("focus"));
    expect(request).toHaveBeenCalledTimes(3);
    expect(unread).toHaveBeenLastCalledWith(false);
    expect(clear).toHaveBeenCalledTimes(1);
    stop();
  });

  it("retries an initial 503 on focus and stops on confirmation of an ordinary account", async () => {
    const { browserWindow, request } = browser();
    const clear = vi.fn();
    request.mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ hasUnread: false }));
    const stop = watchUnreadStatus(vi.fn(), clear);
    await vi.advanceTimersByTimeAsync(1_000);
    browserWindow.dispatchEvent(new Event("focus"));
    expect(request).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(clear).not.toHaveBeenCalled();
    stop();
  });

  it("refreshes visible admin tabs, pauses when hidden, resumes on focus and stops after demotion", async () => {
    const { tab, browserWindow, request } = browser();
    const unread = vi.fn();
    const clear = vi.fn();
    request.mockResolvedValueOnce(Response.json({ hasUnread: false, refresh: true }))
      .mockResolvedValueOnce(Response.json({ hasUnread: true, refresh: true }))
      .mockResolvedValueOnce(Response.json({ hasUnread: false }));
    const stop = watchUnreadStatus(unread, clear);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(unread).toHaveBeenLastCalledWith(true);
    tab.hidden = true;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(request).toHaveBeenCalledTimes(2);
    tab.hidden = false;
    tab.dispatchEvent(new Event("visibilitychange"));
    browserWindow.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(request).toHaveBeenCalledTimes(3);
    expect(unread).toHaveBeenLastCalledWith(false);
    expect(clear).toHaveBeenCalledTimes(1);
    stop();
  });
});
