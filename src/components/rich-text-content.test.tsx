import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichTextContent } from "./rich-text-content";

Object.assign(globalThis, { React });

describe("RichTextContent", () => {
  it("marks protected model links without blocking previous buyers or changing adjacent public links", () => {
    const href = "https://www.enhe-tech.com.cn/api/tools/abc/download?asset=sulphur-encoder";
    const html = renderToStaticMarkup(<RichTextContent content={`[编码器](${href}) [步骤](https://example.org/guide)`} />);
    expect(html).toContain(`href="${href}"`);
    expect(html.match(/class="forum-vip-link-badge"/g)).toHaveLength(1);
    expect(html).not.toContain("data-forum-vip-download");
    expect(html).toContain('href="https://example.org/guide"');
  });
  it("separates public hyperlinks and protected downloads in the same VIP topic", () => {
    const content = "**[教程](public:https://example.org/guide)** [领取](vip:https://example.org/secret) [不安全](public:javascript:alert)";
    const html = renderToStaticMarkup(<RichTextContent content={content} vipPreview />);
    expect(html).toContain('<strong><a href="https://example.org/guide" target="_blank" rel="noopener noreferrer"><span>教程</span></a>');
    expect(html.match(/data-forum-vip-download=/g)).toHaveLength(1);
    expect(html).not.toMatch(/secret|javascript:/);
    const member = renderToStaticMarkup(<RichTextContent content={content} />);
    expect(member).toContain('href="https://example.org/secret"');
    expect(member).not.toMatch(/data-forum-vip-download|javascript:|vip:https|public:https/);
  });
  it("restores historical topic paragraphs with several excess gaps and no prompt heading", () => {
    const lines = ["请根据参考画面构思一个安静的海边小镇，保持同样的光线。", "镜头逐渐移到房屋外侧，记录海浪轻轻拍打礁石的声音。", "最后留出几秒展示天空与海面交接的颜色，画面保持稳定。"];
    const content = ["画面参考", "```", lines.join("\n\n\n\n\n"), "```"].join("\n");
    const html = renderToStaticMarkup(<RichTextContent content={content} />);
    expect(html).toContain("<pre><code>" + lines.join("\n\n") + "</code></pre>");
  });
  it("applies combined formatting recursively in saved content", () => {
    const html = renderToStaticMarkup(<RichTextContent content="[[size=24]][[bg=#dbeafe]]**[ENHE](https://example.test/docs)**[[/bg]][[/size]]" />);
    expect(html).toContain('font-size:24px');
    expect(html).toContain('background-color:#dbeafe');
    expect(html).toContain('<strong><a href="https://example.test/docs"');
    expect(html).not.toContain("[[");
    expect(html).not.toContain("**");
  });
  it("renders supported inline formatting, links, and inserted media", () => {
    const html = renderToStaticMarkup(<RichTextContent
      content={'**bold** [[size=24]]large[[/size]] [[bg=#dbeafe]]marked[[/bg]] [site](/forum) `code`\n\n[[media=image-1]]'}
      attachments={[{ id: "image-1", kind: "image", originalName: "demo.webp", mimeType: "image/webp" }]}
    />);

    expect(html).toContain("<strong><span>bold</span></strong>");
    expect(html).toContain('font-size:24px');
    expect(html).toContain("background-color:#dbeafe");
    expect(html).toContain('href="/forum"');
    expect(html).toContain("<code><span>code</span></code>");
    expect(html).toContain('class="forum-inline-media"');
    expect(html).toContain('/api/forum/media/image-1');
  });

  it("does not render raw HTML or unsafe links", () => {
    const html = renderToStaticMarkup(<RichTextContent content={'<img src=x onerror=alert(1)> [bad](javascript:alert(1))'} />);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain('href="javascript:');
  });

  it("renders opt-in uploaded images and videos between the surrounding paragraphs", () => {
    const html = renderToStaticMarkup(<RichTextContent allowUrlMedia content={
      "Before\n![Product view](/uploads/product.webp)\nBetween\n!video[Demonstration](https://cdn.example.test/demo.mp4)\nAfter"
    } />);
    expect(html).toContain('src="/api/uploads/product.webp"');
    expect(html).toContain('alt="Product view"');
    expect(html).toContain('class="h-auto w-full');
    expect(html).toMatch(/<video[^>]*src="https:\/\/cdn\.example\.test\/demo\.mp4"[^>]*controls=""/u);
    expect(html).toContain('aria-label="Demonstration"');
    expect(html.indexOf("Before")).toBeLessThan(html.indexOf('<img'));
    expect(html.indexOf('<img')).toBeLessThan(html.indexOf("Between"));
    expect(html.indexOf("Between")).toBeLessThan(html.indexOf('<video'));
    expect(html.indexOf('<video')).toBeLessThan(html.indexOf("After"));
  });

  it("keeps URL media disabled for existing forum content", () => {
    const html = renderToStaticMarkup(<RichTextContent content={"![Image](/uploads/product.webp)\n!video[Video](/uploads/demo.mp4)"} />);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<video");
  });

  it.each(["javascript:alert(1)", "data:image/png;base64,abc", "//example.test/image.png", "https://", "https://example.test/\\image.png"])("rejects an unsafe or invalid URL media source: %s", (source) => {
    const html = renderToStaticMarkup(<RichTextContent allowUrlMedia content={`![Image](${source})\n!video[Video](${source})`} />);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<video");
  });

  it("keeps media markers and HTML inside language-fenced code as literal code", () => {
    const html = renderToStaticMarkup(<RichTextContent allowUrlMedia content={'```html\n<img src=x onerror=alert(1)>\n![Image](/uploads/image.webp)\n```'} />);
    expect(html).toContain('<pre><code>&lt;img');
    expect(html).toContain('![Image](/uploads/image.webp)');
    expect(html).not.toContain('<img');
  });
});
