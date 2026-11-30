import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { expect, test } from "@playwright/test";

test("product inline images and videos load through the product-bound redirect at desktop and mobile sizes", async ({ page }) => {
  if (process.env.UPLOAD_DIR?.trim()) throw new Error("Media checks require the isolated app upload directory.");
  const appRoot = process.env.PLAYWRIGHT_USE_PRODUCTION_SERVER === "1" ? resolve(".next/standalone") : process.cwd();
  const uploadRoot = join(appRoot, "public", "uploads");
  mkdirSync(uploadRoot, { recursive: true });
  const fixtureDir = mkdtempSync(join(uploadRoot, "e2e-inline-media-"));
  const imageFile = join(fixtureDir, "sample.webp");
  const videoFile = join(fixtureDir, "sample.mp4");
  writeFileSync(imageFile, readFileSync("public/images/home/flowing-menu/productivity.webp"));
  writeFileSync(videoFile, readFileSync("tests/fixtures/forum-media-video.mp4"));
  try {
    const image = "https://bucket.cos.region.myqcloud.com/files/inline-product.webp";
    const video = "https://bucket.cos.region.myqcloud.com/files/inline-demo.mp4";
    const content = `Before\n\n![Product image](${image})\n\nMiddle\n\n!video[Product video](${video})\n\nAfter`;
    const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(ToolRichContent,{toolId:'published-product',content:${JSON.stringify(content)}})));`;
    const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
    const mediaRequests: string[] = [];
    const directRequests: string[] = [];
    await page.route("https://bucket.cos.region.myqcloud.com/**", route => {
      directRequests.push(route.request().url());
      return route.fulfill({ status: 403, body: "AccessDenied" });
    });
    await page.route("**/api/product-content-media?**", route => {
      const params = new URL(route.request().url()).searchParams;
      expect(params.get("toolId")).toBe("published-product");
      const source = params.get("src");
      expect([image, video]).toContain(source);
      mediaRequests.push(source!);
      return route.fulfill({ status: 307, headers: { location: `/api/uploads/${basename(fixtureDir)}/sample.${source === image ? "webp" : "mp4"}`, "cache-control": "private, no-store" } });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(html => {
      const fixture = document.createElement("section");
      fixture.id = "product-inline-media-fixture";
      fixture.style.cssText = "max-width:900px;padding:16px";
      fixture.innerHTML = html;
      document.body.append(fixture);
    }, markup);
    const fixture = page.locator("#product-inline-media-fixture");
    await fixture.scrollIntoViewIfNeeded();
    await expect.poll(() => fixture.getByRole("img", { name: "Product image" }).evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => fixture.locator("video").evaluate(node => (node as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
    await expect(fixture.locator("video")).toHaveJSProperty("error", null);
    await expect(fixture.locator("video")).toHaveAttribute("controls", "");
    expect(mediaRequests).toEqual(expect.arrayContaining([image, video]));
    expect(directRequests).toEqual([]);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await fixture.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
  } finally {
    for (const file of [imageFile, videoFile]) if (existsSync(file)) unlinkSync(file);
    rmdirSync(fixtureDir);
  }
});
