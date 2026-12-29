"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ZpayPaymentStatusPollerProps = {
  orderId: string;
  toolHref?: string | null;
  awaitingQr?: boolean;
};

export function ZpayPaymentStatusPoller({ orderId, toolHref, awaitingQr = false }: ZpayPaymentStatusPollerProps) {
  const router = useRouter();
  const waitingMessage = awaitingQr ? "正在生成支付二维码，生成后会自动显示。" : "正在等待支付结果，请保持页面打开。";
  const [message, setMessage] = useState(waitingMessage);

  useEffect(() => {
    let stopped = false;
    let attempts = 0;
    let timer: number;
    let navigationTimer: number | undefined;
    let request: { controller?: AbortController } | null = null;

    function pause() {
      window.clearTimeout(timer);
      request?.controller?.abort();
      request = null;
    }

    function leavePaymentPage(target: string) {
      stopped = true;
      const source = window.location.href;
      // The in-app browser may discard client-side navigation while resuming.
      navigationTimer = window.setTimeout(() => {
        if (window.location.href === source) window.location.replace(target);
      }, 5000);
      router.replace(target);
    }

    async function poll() {
      if (stopped || request || document.visibilityState === "hidden") return;
      window.clearTimeout(timer);
      const read = { controller: typeof AbortController === "undefined" ? undefined : new AbortController() };
      request = read;
      attempts += 1;

      function finish() {
        // A suspended browser can finish an older read after a fresh one.
        if (request !== read) return;
        request = null;
        window.clearTimeout(timer);
        if (!stopped && attempts < 300) timer = window.setTimeout(poll, 3000);
      }

      timer = window.setTimeout(() => {
        // Some webviews never reject a suspended fetch, even after abort().
        finish();
        read.controller?.abort();
      }, 8000);
      try {
        const response = await fetch(`/api/orders/${orderId}/payment-status`, { cache: "no-store", signal: read.controller?.signal });
        if (request !== read) return;
        if (response.status === 401) {
          setMessage("请重新登录查看订单，请勿重复付款。");
          leavePaymentPage("/login?" + new URLSearchParams({ returnTo: `/orders/${orderId}` }));
          return;
        }
        if (!response.ok) {
          setMessage(awaitingQr ? "暂时无法读取二维码状态，正在重试。" : "正在重新确认付款结果，请勿重复付款。");
          return;
        }
        const data = (await response.json()) as {
          unlocked?: boolean;
          orderStatus?: string;
          paymentExpired?: boolean;
          paymentEntryReady?: boolean;
          paymentEntryNeedsAttention?: boolean;
        };
        if (request !== read) return;
        if (data.paymentExpired || data.orderStatus === "cancelled" || data.orderStatus === "refunded") {
          stopped = true;
          setMessage("当前付款入口已关闭，正在更新订单状态。");
          router.refresh();
          return;
        }
        if (data.unlocked) {
          setMessage("付款已确认，正在跳转…");
          leavePaymentPage(toolHref || `/orders/${orderId}?paid=success`);
          return;
        }
        if (awaitingQr && (data.paymentEntryReady || data.paymentEntryNeedsAttention)) {
          stopped = true;
          router.refresh();
          return;
        }
        setMessage(waitingMessage);
      } catch {
        if (request === read && !stopped) setMessage(waitingMessage);
      } finally {
        finish();
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") pause();
      else void poll();
    }

    timer = window.setTimeout(poll, 2000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", poll);
    window.addEventListener("focus", poll);
    window.addEventListener("online", poll);
    return () => {
      stopped = true;
      pause();
      window.clearTimeout(navigationTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", poll);
      window.removeEventListener("focus", poll);
      window.removeEventListener("online", poll);
    };
  }, [awaitingQr, orderId, router, toolHref, waitingMessage]);

  return (
    <div className="status-success mt-6" aria-live="polite">
      {message}
    </div>
  );
}
