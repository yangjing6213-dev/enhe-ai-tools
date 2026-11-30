import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`WeChat QR is visible on the first mount and remains square at ${width}px`, async ({ page }) => {
    const payload = "weixin://wxpay/bizpayurl?pr=local-synthetic-order";
    const renderer = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {PaymentQrCode} from './src/components/payment-qr-code.tsx'; process.stdout.write(renderToStaticMarkup(React.createElement(PaymentQrCode,{value:${JSON.stringify(payload)},label:'微信支付二维码'})));`;
    const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", renderer], { encoding: "utf8" });
    let remoteImageRequests = 0;
    const orderWrites: string[] = [];
    await page.route("https://payment-image.example.test/**", route => {
      remoteImageRequests += 1;
      return route.fulfill({ status: 503, body: "Synthetic image is not ready." });
    });
    page.on("request", request => {
      if (request.method() !== "GET" && /\/api\/orders\//u.test(request.url())) orderWrites.push(request.method());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/login", { waitUntil: "networkidle" });

    const mount = async () => page.evaluate(html => {
      const frame = document.createElement("section");
      frame.id = "initial-payment-qr-probe";
      frame.style.cssText = "box-sizing:border-box;width:280px;max-width:100%;padding:16px;border:1px solid #d8d8d8;background:#fff";
      frame.innerHTML = `<div class="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-100 p-4 text-center text-sm text-slate-900">${html}</div>`;
      document.body.append(frame);
    }, markup);

    await mount();
    const frame = page.locator("#initial-payment-qr-probe");
    const qr = frame.getByRole("img", { name: "微信支付二维码", exact: true });
    await expect(qr).toBeVisible();
    await expect(qr).toHaveJSProperty("tagName", "svg");
    await expect(frame.locator("img")).toHaveCount(0);
    await expect(frame).not.toContainText(payload);
    const bounds = await qr.boundingBox();
    expect(bounds!.width).toBeGreaterThan(100);
    expect(bounds!.width).toBeLessThanOrEqual(214);
    expect(Math.abs(bounds!.width - bounds!.height)).toBeLessThan(0.1);
    const fills = await qr.locator("path").evaluateAll(paths => paths.map(path => getComputedStyle(path).fill));
    expect(fills).toContain("rgb(255, 255, 255)");
    expect(fills).toContain("rgb(0, 0, 0)");
    const initialModules = await qr.locator("path").evaluateAll(paths => paths.map(path => path.getAttribute("d")));
    await page.screenshot({ path: test.info().outputPath(`wechat-first-entry-${width}.png`), fullPage: false });

    await page.reload({ waitUntil: "networkidle" });
    await mount();
    await expect(qr).toBeVisible();
    expect(await qr.locator("path").evaluateAll(paths => paths.map(path => path.getAttribute("d")))).toEqual(initialModules);
    expect(remoteImageRequests).toBe(0);
    expect(orderWrites).toEqual([]);
  });
}
