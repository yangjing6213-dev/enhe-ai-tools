import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ToolRichContent } from "./tool-rich-content";

Object.assign(globalThis, { React });

describe("product detailed introduction rich content", () => {
  it("restores a long blank gap containing spaces in an English product example", () => {
    const lines = ["1. Write a brief overview of the problem and explain why it matters.", "2. Outline two ways to address it using only the available sources."];
    const content = ["Example", "```", lines.join("\n \n\t\n\n\n\n"), "```"].join("\r\n");
    const html = renderToStaticMarkup(<ToolRichContent content={content} />);
    expect(html).toContain("<pre><code>" + lines.join("\n\n") + "</code></pre>");
  });
  it("routes private COS images and videos through the current published product context", () => {
    const image = "https://bucket.cos.region.myqcloud.com/files/product.webp";
    const video = "https://bucket.cos.region.myqcloud.com/files/demo.mp4";
    const html = renderToStaticMarkup(<ToolRichContent toolId="published-tool" content={`![Product](${image})\n\n!video[Demo](${video})`} />);
    expect(html).toContain(`src="/api/product-content-media?toolId=published-tool&amp;src=${encodeURIComponent(image)}"`);
    expect(html).toContain(`src="/api/product-content-media?toolId=published-tool&amp;src=${encodeURIComponent(video)}"`);
    expect(html).not.toContain(`src="${image}"`);
    expect(html).not.toContain(`src="${video}"`);
  });
  it("renders product media, code and formatting rather than showing editor markers", () => {
    const html = renderToStaticMarkup(<ToolRichContent content={'**Before**\n\n![产品图](/uploads/product.webp)\n\n[[size=24]]Middle[[/size]]\n\n!video[产品演示](/uploads/demo.mp4)\n\n```ts\nconst count = 1 < 2;\n```\n\n[[bg=#dbeafe]]After[[/bg]]'} />);
    expect(html).toContain('rich-text-content');
    expect(html).toContain('<strong><span>Before</span></strong>');
    expect(html).toContain('src="/api/uploads/product.webp"');
    expect(html).toContain('font-size:24px');
    expect(html).toMatch(/<video[^>]*src="\/api\/uploads\/demo\.mp4"/u);
    expect(html).toContain('<pre><code>const count = 1 &lt; 2;</code></pre>');
    expect(html).toContain('background-color:#dbeafe');
  });

  it("renders inserted tables and preserves detail text tone and custom classes", () => {
    const html = renderToStaticMarkup(<ToolRichContent tone="muted" className="detail-content" content={'| Name | Purpose |\n| --- | --- |\n| ENHE | AI |'} />);
    expect(html).toContain('<table class="rich-text-table">');
    expect(html).toContain('<th scope="col"><span>Name</span></th>');
    expect(html).toContain('text-[#8F9DB2]');
    expect(html).toContain('detail-content');
  });

  it("preserves exact legacy whitespace, lists, emoji and automatic bare URL links", () => {
    const content = '  Hello 👩🏽‍💻\n\n  Steps:\n1. Download ✅\n2. Open\n\n\n  Done';
    const html = renderToStaticMarkup(<ToolRichContent content={content} />);
    expect(html).toContain(content);
    expect(html).toContain('whitespace-pre-wrap');
    expect(html).not.toContain('<p>');
    expect(html).not.toContain('<ol>');
    const link = renderToStaticMarkup(<ToolRichContent content={'See https://example.test/download\n<script>alert(1)</script>'} />);
    expect(link).toContain('href="https://example.test/download"');
    expect(link).toContain('&lt;script&gt;');
    expect(link).not.toContain('<script>');
  });
});
