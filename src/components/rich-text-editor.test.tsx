import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { insertMarkdownTableAtSelection, insertTextAtSelection, RichTextEditor, wrapTextSelection } from "./rich-text-editor";
import { RichTextContent } from "./rich-text-content";

Object.assign(globalThis, { React });

describe("rich text editor", () => {
  it("exposes visual formatting tools and keeps a hidden named storage field in the form", () => {
    const html = renderToStaticMarkup(<RichTextEditor name="content" locale="zh" required maxLength={5000} />);
    for (const label of ["加粗", "字号", "超链接", "背景色", "行内代码", "代码块", "插入表格"]) expect(html).toContain(label);
    expect(html.match(/rich-text-editor__action/g)).toHaveLength(5);
    expect(html).toContain('name="content"');
    expect(html).toContain("maxLength=");
    expect(html).toContain('contentEditable="true"');
    expect(html).toContain('role="textbox"');
    expect(html).toMatch(/<textarea[^>]*hidden=""[^>]*name="content"|<textarea[^>]*name="content"[^>]*hidden=""/);
  });

  it("offers the same formatting actions in English", () => {
    const html = renderToStaticMarkup(<RichTextEditor name="englishContent" locale="en" />);
    for (const label of ["Bold", "Size", "Link", "Highlight", "Inline code", "Code block", "Insert table"]) expect(html).toContain(label);
    expect(html.match(/rich-text-editor__action/g)).toHaveLength(5);
    expect(html).toContain('name="englishContent"');
  });

  it("exposes a stable label on the visible editor", () => {
    const html = renderToStaticMarkup(<RichTextEditor name="content" locale="zh" id="forum-post-content" ariaLabel="内容" />);
    expect(html).toContain('id="forum-post-content"');
    expect(html).toContain('aria-label="内容"');
  });

  it.each(["zh", "en"] as const)("offers explicit VIP downloads only in the enabled topic editor (%s)", locale => {
    const content = "[Docs](public:https://docs.test/guide) [File](vip:https://files.test/download)";
    const html = renderToStaticMarkup(<RichTextEditor name="content" locale={locale} forumLinks forumVipTopic defaultValue={content} />);
    expect(html).toContain(locale === "zh" ? "VIP 下载链接" : "VIP download link");
    expect(html).toContain(locale === "zh" ? "链接地址" : "Link URL");
    expect(html).toContain('data-forum-link="vip"');
    expect(html).toContain('data-forum-link="public"');
    expect(html).not.toContain('href="vip:');
    expect(html).not.toContain('href="public:');
    expect(html).not.toMatch(/<input[^>]*type="checkbox"[^>]*checked/);
    expect(renderToStaticMarkup(<RichTextEditor name="content" locale={locale} />)).not.toContain("<dialog");
  });

  it("opts only an explicitly enabled visual editor into the site sticker picker", () => {
    const enabled = renderToStaticMarkup(<RichTextEditor name="content" locale="zh" emojiPicker />);
    const disabled = renderToStaticMarkup(<RichTextEditor name="content" locale="zh" />);
    expect(enabled).toMatch(/<div[^>]*contentEditable="true"[^>]*data-emoji-picker="on"/);
    expect(disabled).not.toMatch(/<div[^>]*data-emoji-picker="on"/);
  });

  it("loads saved formatting visually while preserving original markers only in the backing field", () => {
    const saved = "**ENHE** [[size=24]]Large[[/size]] [[bg=#dbeafe]]Marked[[/bg]]";
    const html = renderToStaticMarkup(<RichTextEditor name="content" locale="zh" defaultValue={saved} />);
    expect(html).toContain("<strong>");
    expect(html).toContain("font-size:24px");
    expect(html).toContain("background-color:#dbeafe");
    expect(html).toContain(saved);
  });

  it("sends external attachment insertion to the visual surface with its metadata", () => {
    let inserted: CustomEvent | undefined;
    const textarea = {
      dataset: { visualEditor: "true" },
      dispatchEvent(event: CustomEvent) { inserted = event; return true; },
    } as unknown as HTMLTextAreaElement;
    insertTextAtSelection(textarea, "[[media:example]]\n", { id: "example", kind: "image", name: "example.webp" });
    expect(inserted?.type).toBe("rich-text-insert");
    expect(inserted?.detail).toEqual({ text: "[[media:example]]\n", media: { id: "example", kind: "image", name: "example.webp" } });
  });

  it.each([
    { prefix: "**", suffix: "**", marker: "<strong><span>ENHE</span></strong>" },
    { prefix: "[[size=24]]", suffix: "[[/size]]", marker: "font-size:24px" },
    { prefix: "[[bg=#dbeafe]]", suffix: "[[/bg]]", marker: "background-color:#dbeafe" },
  ])("applies $prefix formatting and renders it in saved topic content", ({ prefix, suffix, marker }) => {
    const formatted = wrapTextSelection("ENHE", 0, 4, prefix, suffix, "文字");
    const html = renderToStaticMarkup(<RichTextContent content={formatted.value} />);

    expect(formatted.value).toBe(`${prefix}ENHE${suffix}`);
    expect(formatted.selectionStart).toBe(prefix.length);
    expect(formatted.selectionEnd).toBe(prefix.length + 4);
    expect(html).toContain(marker);
  });

  it("separates a code block selected inside a paragraph and keeps the code selected", () => {
    const code = "const count = 1 < 2;";
    const value = `Before ${code} After`;
    const start = value.indexOf(code);
    const formatted = wrapTextSelection(value, start, start + code.length, "```\n", "\n```", "text", true);
    const html = renderToStaticMarkup(<RichTextContent content={formatted.value} />);

    expect(formatted.value).toBe(`Before \n\n\`\`\`\n${code}\n\`\`\`\n\n After`);
    expect(formatted.value.slice(formatted.selectionStart, formatted.selectionEnd)).toBe(code);
    expect(formatted.selectionStart).toBe("Before \n\n```\n".length);
    expect(html).toContain("<p><span>Before</span></p>");
    expect(html).toContain("<pre><code>const count = 1 &lt; 2;</code></pre>");
    expect(html).toContain("<p><span>After</span></p>");
    expect(html).not.toContain("```");
  });

  it("avoids adding outside blank lines when the code selection occupies the whole textarea", () => {
    const formatted = wrapTextSelection("ENHE", 0, 4, "```\n", "\n```", "text", true);

    expect(formatted.value).toBe("```\nENHE\n```");
    expect(formatted.selectionStart).toBe(4);
    expect(formatted.selectionEnd).toBe(8);
  });

  it("inserts an editable markdown table at the current selection", () => {
    let focused = false;
    let inputDispatched = false;
    const textareaStub: {
      value: string;
      selectionStart: number;
      selectionEnd: number;
      setRangeText(inserted: string, start: number, end: number): void;
      focus(): void;
      dispatchEvent(event: Event): boolean;
    } = {
      value: "前后",
      selectionStart: 1,
      selectionEnd: 1,
      setRangeText(inserted: string, start: number, end: number) {
        this.value = `${this.value.slice(0, start)}${inserted}${this.value.slice(end)}`;
        this.selectionStart = this.selectionEnd = start + inserted.length;
      },
      focus() { focused = true; },
      dispatchEvent(event: Event) { inputDispatched = event.type === "input"; return true; },
    };
    const textarea = textareaStub as unknown as HTMLTextAreaElement;

    insertMarkdownTableAtSelection(textarea, "zh");

    expect(textareaStub.value).toBe("前\n\n| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |\n\n后");
    expect(focused).toBe(true);
    expect(inputDispatched).toBe(true);
  });

  it("renders inserted markdown tables as accessible HTML tables", () => {
    const html = renderToStaticMarkup(<RichTextContent content={"| 名称 | 用途 |\n| --- | --- |\n| ENHE | AI 工具 |"} />);

    expect(html).toContain('<table class="rich-text-table">');
    expect(html).toContain("<th scope=\"col\"><span>名称</span></th>");
    expect(html).toContain("<td><span>AI 工具</span></td>");
  });
});
