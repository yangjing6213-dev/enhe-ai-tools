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

    async function poll() {
      attempts += 1;
      try {
        const response = await fetch(`/api/orders/${orderId}/payment-status`, { cache: "no-store" });
        if (!response.ok) {
          if (!stopped) setMessage(awaitingQr ? "暂时无法读取二维码状态，正在重试。" : "暂时无法读取支付结果，请稍后刷新页面。");
          if (!stopped && attempts < 300) timer = window.setTimeout(poll, 3000);
          return;
        }
        const data = (await response.json()) as {
          unlocked?: boolean;
          orderStatus?: string;
          paymentExpired?: boolean;
          paymentEntryReady?: boolean;
          paymentEntryNeedsAttention?: boolean;
        };
        if (stopped) return;
        if (data.unlocked) {
          setMessage("支付成功，下载链接已解锁，正在跳转...");
          const target = toolHref || `/orders/${orderId}?paid=success`;
          router.replace(target);
          return;
        }
        if (data.paymentExpired || data.orderStatus === "cancelled" || data.orderStatus === "refunded") {
          setMessage("当前付款入口已关闭，正在更新订单状态。");
          router.refresh();
          return;
        }
        if (awaitingQr && (data.paymentEntryReady || data.paymentEntryNeedsAttention)) {
          stopped = true;
          router.refresh();
          return;
        }
        if (!stopped) {
          setMessage(waitingMessage);
        }
      } catch {
        if (!stopped) setMessage(waitingMessage);
      }

      if (!stopped && attempts < 300) {
        timer = window.setTimeout(poll, 3000);
      }
    }

    timer = window.setTimeout(poll, 2000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [awaitingQr, orderId, router, toolHref, waitingMessage]);

  return (
    <div className="status-success mt-6" aria-live="polite">
      {message}
    </div>
  );
}
