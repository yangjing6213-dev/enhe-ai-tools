import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

for (const route of ["/", "/en"] as const) {
  for (const width of [390, 1440] as const) {
    test(`product code blocks keep white ink on their dark surface at ${route} ${width}px`, async ({ page }) => {
      const content = "普通正文与 `inline` 代码。\n\n```js\nconsole.log('ENHE');\n```\n\n代码后文字。[来源](https://example.test/source)";
      const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; import {NewsContent} from './src/app/ai-news/[slug]/page-shell.tsx'; import {renderNewsContentBlocks} from './src/lib/ai-news.ts'; globalThis.React=React; process.stdout.write(JSON.stringify({product:renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(ToolRichContent,{content:${JSON.stringify(content)}}),React.createElement(ToolRichContent,{content:'Plain source https://example.test/plain'}))),news:renderToStaticMarkup(React.createElement(NewsContent,{blocks:renderNewsContentBlocks(${JSON.stringify(content)})}))}));`;
      const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route, { waitUntil: "networkidle" });
      await page.evaluate((html) => {
        const fixture = document.createElement("div");
        fixture.id = "product-code-contrast-fixture";
        fixture.className = "enhe-redesign-production";
        const rendered = JSON.parse(html) as { product: string; news: string };
        fixture.innerHTML = `<section class="tool-detail-page"><div class="tool-detail-copy-card rounded-2xl border border-white/10 bg-white/8 p-5">${rendered.product}</div></section><section class="ai-news-page">${rendered.news}</section>`;
        document.body.append(fixture);
      }, markup);
      const fixture = page.locator("#product-code-contrast-fixture");
      const product = fixture.locator(".tool-detail-page");
      const block = product.locator("pre");
      const code = block.locator("code");
      await expect(code).toHaveText("console.log('ENHE');");
      await expect(block).toHaveCSS("background-color", "rgb(7, 17, 45)");
      const ink = await code.evaluate(element => ({ color: getComputedStyle(element).color, fill: getComputedStyle(element).webkitTextFillColor }));
      expect(ink).toEqual({ color: "rgb(255, 255, 255)", fill: "rgb(255, 255, 255)" });
      await expect(product.locator("p").first()).toHaveCSS("color", "rgb(0, 0, 0)");
      await expect(product.locator("p code")).toHaveCSS("-webkit-text-fill-color", "rgb(0, 0, 0)");
      const newsCode = fixture.locator(".ai-news-article-content pre code");
      await expect(newsCode).toHaveText("console.log('ENHE');");
      await expect(newsCode).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(newsCode).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
      for (const link of await fixture.locator("a").all()) {
        await expect(link).toHaveCSS("color", "rgb(4, 98, 194)");
        await expect(link).toHaveCSS("-webkit-text-fill-color", "rgb(4, 98, 194)");
      }
      expect(await block.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    });
  }
}
