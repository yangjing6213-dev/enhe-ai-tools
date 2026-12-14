import { describe, expect, it } from "vitest";
import { richTextToEditableHtml } from "./rich-text-visual";
import { parseRichTextBlocks, parseRichTextInline } from "./rich-text-document";

describe("visual rich text compatibility", () => {
  it("restores per-link choices and classifies unmarked downloads only for historical VIP topics", () => {
    const source = "[文档](https://example.test/docs) [文件](https://pan.baidu.com/s/resource) [领取](vip:https://test.org/access) [普通](public:https://test.org/download)";
    const html = richTextToEditableHtml(source, { forumLinks: true, forumVipTopic: true });
    expect(html).toContain('href="https://example.test/docs" data-forum-link="public"');
    expect(html).toContain('href="https://pan.baidu.com/s/resource" data-forum-link="vip"');
    expect(html).toContain('href="https://test.org/access" data-forum-link="vip"');
    expect(html).toContain('href="https://test.org/download" data-forum-link="public"');
    expect(richTextToEditableHtml(source, { forumLinks: true })).toContain('href="https://pan.baidu.com/s/resource" data-forum-link="public"');
    expect(richTextToEditableHtml(source)).not.toContain("data-forum-link");
  });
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

describe("code block spacing", () => {
  it("restores paragraph spacing in a historical prompt shown in the editor and on the published page", () => {
    const stored = "**提示词模板：**\n\n```\n第一段，保留内容。\n\n\n\n\n第二段，保留内容。\n\n\n\n负面提示词：\n```";
    const expected = "第一段，保留内容。\n\n第二段，保留内容。\n\n负面提示词：";
    expect(parseRichTextBlocks(stored, false).at(-1)).toEqual({ type: "code", text: expected });
    expect(richTextToEditableHtml(stored)).toContain("<pre><code>" + expected + "</code></pre>");
  });

  it("compacts repeated historical launcher gaps while retaining command indentation", () => {
    const sections = [
      "@echo off", "setlocal", "set CONFIG=settings.json", "pushd \"%~dp0\"", "if exist \"%CONFIG%\" (",
      "  echo Loaded", "  rem Keep indentation and trailing spaces  ", ")", "popd", "endlocal", "exit /b 0",
    ];
    const stored = "三步安装\n\n```\n" + sections.join("\n".repeat(5)) + "\n```";
    expect(parseRichTextBlocks(stored, false).at(-1)).toEqual({ type: "code", text: sections.join("\n\n") });
    expect(richTextToEditableHtml(stored)).toContain("<pre><code>@echo off\n\nsetlocal");
  });

  it("compacts repeated editor gaps in prompt templates that start with a short title", () => {
    const lines = [
      "Storyboard outline", "Scene 1", "Keep the lighting consistent throughout the entire opening sequence.",
      "Scene 2", "Explain how the subjects should move through the frame.",
      "Scene 3", "Include a single clear instruction for every new shot.",
      "Scene 4", "Use one reference image to keep the character consistent.",
    ];
    const stored = "完整提示词（英文）\n\n```\n" + lines.join("\n".repeat(5)) + "\n```";
    expect(parseRichTextBlocks(stored, false).at(-1)).toEqual({ type: "code", text: lines.join("\n\n") });
  });

  it("keeps deliberately spaced groups in unlabelled program code", () => {
    const program = Array.from({ length: 11 }, (_, index) => "def example_" + index + "():\n    pass").join("\n".repeat(5));
    const stored = "```\n" + program + "\n```";
    expect(parseRichTextBlocks(stored, false).at(-1)).toEqual({ type: "code", text: program });
  });

  it("does not change deliberate whitespace in code or a fenced block with a language", () => {
    const program = "def example():\n\n\n\n    return 'keep tabs and spaces'  \n\n";
    const withHeading = "**提示词模板：**\n\n```\n" + program + "\n```";
    expect(parseRichTextBlocks(withHeading, false).at(-1)).toEqual({ type: "code", text: program });
    const fencedText = "第一段，保留内容。\n\n\n\n第二段，保留内容。";
    expect(richTextToEditableHtml("提示词模板：\n\n```text\n" + fencedText + "\n```")).toContain('<pre data-code-info="text"><code>' + fencedText + "</code></pre>");
    expect(richTextToEditableHtml("```\n" + fencedText + "\n```")).toContain("<pre><code>" + fencedText + "</code></pre>");
  });
});
