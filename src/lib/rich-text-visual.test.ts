import { describe, expect, it } from "vitest";
import { richTextToEditableHtml } from "./rich-text-visual";
import { parseRichTextInline } from "./rich-text-document";

describe("visual rich text compatibility", () => {
  it("shows combined legacy formatting as styled content instead of raw markers", () => {
    const html = richTextToEditableHtml("[[size=24]][[bg=#dbeafe]]**[ENHE](https://example.test/docs)**[[/bg]][[/size]]");
    expect(html).toContain('<span style="font-size:24px"><span style="background-color:#dbeafe"><strong><a href="https://example.test/docs">ENHE</a></strong></span></span>');
    expect(html).not.toContain("[[size=");
    expect(html).not.toContain("**");
  });

  it("escapes unsupported HTML and rejects unsafe links when preparing the editable DOM", () => {
    const html = richTextToEditableHtml('<img src=x onerror=alert(1)>\n\n[unsafe](javascript:alert(1))');
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain('href="javascript:');
  });

  it("preserves original media sources separately from authenticated preview URLs", () => {
    const source = "https://bucket.cos.region.myqcloud.com/files/picture.webp";
    const preview = `/api/product-content-media?preview=1&src=${encodeURIComponent(source)}`;
    const html = richTextToEditableHtml(`![Picture](${source})`, { resolveMediaSrc: () => preview });
    expect(html).toContain(`data-rich-url-source="${source}"`);
    expect(html).toContain(`src="${preview.replace(/&/gu, "&amp;")}"`);
  });

  it("renders existing forum image and video attachments without exposing media markers", () => {
    const html = richTextToEditableHtml("[[media:image-1]]\n\n[[media:video-1]]", { attachments: [
      { id: "image-1", kind: "image", originalName: "Picture.webp" },
      { id: "video-1", kind: "video", originalName: "Demo.mp4" },
    ] });
    expect(html).toContain('<img src="/api/forum/media/image-1"');
    expect(html).toContain('<video src="/api/forum/media/video-1"');
    expect(html).not.toContain("[[media:");
  });

  it("keeps news headings in their existing two- and three-hash convention", () => {
    expect(richTextToEditableHtml("## Heading\n\n### Subheading", { headingStyle: "news" })).toBe("<h2>Heading</h2><p><br></p><h3>Subheading</h3>");
  });

  it("decodes escaped literal formatting symbols without executing them", () => {
    expect(parseRichTextInline("\\*\\*literal\\*\\*").map(part => "text" in part ? part.text : "").join("")).toBe("**literal**");
    expect(richTextToEditableHtml("| First | Second |\n| --- | --- |\n| left \\| right | text |")).toContain("<td>left | right</td><td>text</td>");
  });

  it("keeps escaped stars inside bold and formatted inline code", () => {
    expect(richTextToEditableHtml(String.raw`**tail\***`)).toBe("<p><strong>tail*</strong></p>");
    expect(richTextToEditableHtml("**`\\*\\*x\\*\\*`**")).toContain("<strong><code>**x**</code></strong>");
  });

  it("recognizes a table delimiter after an escaped literal backslash", () => {
    const source = "| First | Second |\n| --- | --- |\n| slash \\\\| second |";
    expect(richTextToEditableHtml(source)).toContain("<td>slash \\</td><td>second</td>");
  });

  it("keeps the original local media URL in the saved source attribute", () => {
    expect(richTextToEditableHtml("![Picture](/uploads/picture.webp)")).toContain('data-rich-url-source="/uploads/picture.webp"');
  });
});
