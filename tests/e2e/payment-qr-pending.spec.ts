import { build } from "esbuild";
import { expect, test } from "@playwright/test";

async function pendingPaymentHarness() {
  const result = await build({
    stdin: {
      contents: `
        import React from 'react';
        import {createRoot} from 'react-dom/client';
        import {ZpayPaymentStatusPoller} from './src/components/zpay-payment-status-poller.tsx';
        import {PaymentQrCode} from './src/components/payment-qr-code.tsx';
        const container=document.createElement('section');
        container.id='pending-qr-browser-probe';
        container.style.cssText='max-width:320px;padding:16px;background:white';
        document.body.append(container);
        const root=createRoot(container);
        root.render(<ZpayPaymentStatusPoller orderId='local-pending-qr' awaitingQr />);
        window.addEventListener('local-payment-router-refresh',()=>{
          window.__localPaymentRefreshes=(window.__localPaymentRefreshes||0)+1;
          root.render(window.__localPaymentAttention
            ? <p>支付订单需要核对</p>
            : <PaymentQrCode value='weixin://wxpay/bizpayurl?pr=local-ready-qr' label='微信支付二维码' />);
        });
      `,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "isolated-payment-router",
      setup(builder) {
        builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "router", namespace: "local-router" }));
        builder.onLoad({ filter: /^router$/, namespace: "local-router" }, () => ({
          contents: "const router={refresh(){window.dispatchEvent(new Event('local-payment-router-refresh'));},replace(url){window.__localPaymentReplacement=url;}};export function useRouter(){return router;}",
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

for (const outcome of ["ready", "attention"] as const) {
  test(`pending QR automatically refreshes its view when status becomes ${outcome}`, async ({ page }) => {
    const harness = await pendingPaymentHarness();
    const requests: string[] = [];
    let reads = 0;
    let mainNavigations = 0;
    page.on("framenavigated", frame => { if (frame === page.mainFrame()) mainNavigations += 1; });
    await page.route("**/api/orders/local-pending-qr/payment-status", route => {
      requests.push(route.request().method());
      reads += 1;
      return route.fulfill({ json: {
        orderStatus: "pending_payment", unlocked: false,
        paymentEntryReady: outcome === "ready" && reads > 1,
        paymentEntryNeedsAttention: outcome === "attention" && reads > 1,
      } });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login", { waitUntil: "networkidle" });
    const initialNavigations = mainNavigations;
    await page.evaluate(attention => { (window as unknown as { __localPaymentAttention: boolean }).__localPaymentAttention = attention; }, outcome === "attention");
    await page.evaluate(harness);
    const panel = page.locator("#pending-qr-browser-probe");
    await expect(panel).toContainText("正在生成支付二维码，生成后会自动显示。");
    if (outcome === "ready") await expect(panel.getByRole("img", { name: "微信支付二维码", exact: true })).toBeVisible({ timeout: 10000 });
    else await expect(panel).toHaveText("支付订单需要核对", { timeout: 10000 });
    expect(reads).toBe(2);
    expect(requests).toEqual(["GET", "GET"]);
    expect(mainNavigations).toBe(initialNavigations);
    expect(await page.evaluate(() => (window as unknown as { __localPaymentRefreshes: number }).__localPaymentRefreshes)).toBe(1);
    expect(await page.evaluate(() => (window as unknown as { __localPaymentReplacement?: string }).__localPaymentReplacement)).toBeUndefined();
  });
}

test("returning from a wallet rechecks payment and leaves even if client navigation stalls", async ({ page }) => {
  const harness = await pendingPaymentHarness();
  const reads: string[] = [];
  await page.route("**/api/orders/local-pending-qr/payment-status", route => {
    reads.push(route.request().method());
    return route.fulfill({ json: { orderStatus: "activated", unlocked: true } });
  });
  await page.route("**/orders/local-pending-qr?paid=success", route =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: "<main>已付款</main>" }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.evaluate(harness);
  const panel = page.locator("#pending-qr-browser-probe");
  await expect(panel).toContainText("正在生成支付二维码");
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    window.dispatchEvent(new Event("focus"));
  });
  await expect(panel).toContainText("付款已确认", { timeout: 1600 });
  expect(await page.evaluate(() => (window as unknown as { __localPaymentReplacement?: string }).__localPaymentReplacement))
    .toBe("/orders/local-pending-qr?paid=success");
  await expect(page.getByRole("main")).toHaveText("已付款", { timeout: 10000 });
  expect(reads).toEqual(["GET"]);
});
