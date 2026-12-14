import { parseRichTextBlocks, parseRichTextInline, safeRichTextHref, type RichTextInline } from "@/lib/rich-text-document";
import { isLegacyForumDownload } from "@/lib/forum-links";

type VisualOptions = {
  forumLinks?: boolean;
  forumVipTopic?: boolean;
  resolveMediaSrc?: (source: string) => string;
  attachments?: Array<{ id: string; kind: string; originalName: string }>;
  headingStyle?: "forum" | "news";
};

export function escapeRichTextHtml(text: string) {
  return text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;");
}

export function richTextToEditableHtml(content: string, options: VisualOptions = {}) {
  const escape = escapeRichTextHtml;
  const attachment = (id: string) => {
    const item = options.attachments?.find(entry => entry.id === id);
    const url = `/api/forum/media/${encodeURIComponent(id)}`;
    const label = escape(item?.originalName || "附件");
    const body = item?.kind === "video" ? `<video src="${url}" controls playsinline preload="metadata" aria-label="${label}"></video>`
      : item ? `<img src="${url}" alt="${label}">` : `<span>${label}</span>`;
    return `<span contenteditable="false" data-rich-forum-media="${escape(id)}" class="rich-text-editor__media">${body}</span>`;
  };
  const inline = (parts: RichTextInline[]): string => parts.map(part => {
    if (part.type === "text") return escape(part.text);
    if (part.type === "code") return `<code>${escape(part.text)}</code>`;
    if (part.type === "media") return attachment(part.id);
    if (part.type === "bold") return `<strong>${inline(part.children)}</strong>`;
    if (part.type === "highlight") return `<mark>${inline(part.children)}</mark>`;
    if (part.type === "size") return `<span style="font-size:${part.size}px">${inline(part.children)}</span>`;
    if (part.type === "background") return `<span style="background-color:${part.color}">${inline(part.children)}</span>`;
    if (part.type === "link") {
      const label = inline(part.children);
      if (!part.href) return label;
      const access = part.forumLink ?? (options.forumVipTopic && isLegacyForumDownload(part.href, label) ? "vip" : "public");
      const attribute = options.forumLinks ? ` data-forum-link="${access}"` : "";
      return `<a href="${escape(part.href)}"${attribute}>${label}</a>`;
    }
    return "";
  }).join("");
  const text = (value: string) => inline(parseRichTextInline(value)).replace(/\n/gu, "<br>");
  const blocks = parseRichTextBlocks(content, true, options.headingStyle).map(block => {
    if (block.type === "paragraph") return `<p>${text(block.text)}</p>`;
    if (block.type === "heading") return `<h${block.level}>${text(block.text)}</h${block.level}>`;
    if (block.type === "quote") return `<blockquote>${text(block.text)}</blockquote>`;
    if (block.type === "code") return `<pre${block.info ? ` data-code-info="${escape(block.info)}"` : ""}><code>${escape(block.text)}</code></pre>`;
    if (block.type === "media") return `<p>${attachment(block.id)}</p>`;
    if (block.type === "table") return `<table><tbody>${block.rows.map((row, index) => `<tr>${row.map(cell => `<${index ? "td" : "th"}>${text(cell)}</${index ? "td" : "th"}>`).join("")}</tr>`).join("")}</tbody></table>`;
    const src = escape(options.resolveMediaSrc?.(block.src) ?? block.src);
    const label = escape(block.label);
    const media = block.kind === "image" ? `<img src="${src}" alt="${label}">` : `<video src="${src}" controls playsinline preload="metadata" aria-label="${label}"></video>`;
    return `<figure contenteditable="false" data-rich-url-kind="${block.kind}" data-rich-url-source="${escape(block.originalSrc)}" data-rich-url-label="${label}">${media}</figure>`;
  });
  return blocks.join("<p><br></p>") || "<p><br></p>";
}

type Marks = { bold?: boolean; size?: number; background?: string; href?: string; code?: boolean };
type Run = { text: string; marks: Marks };

function backgroundColor(value: string) {
  const lower = value.toLowerCase().replace(/\s/gu, "");
  return ({ "#fff3cd": "#fff3cd", "rgb(255,243,205)": "#fff3cd", "#dbeafe": "#dbeafe", "rgb(219,234,254)": "#dbeafe", "#fce7f3": "#fce7f3", "rgb(252,231,243)": "#fce7f3" } as Record<string, string>)[lower];
}

function markdownText(text: string) {
  return text.replace(/\\/gu, "\\\\").replace(/([*\[\]`|])/gu, "\\$1");
}

function formatRun({ text, marks }: Run) {
  if (text === "\n") return text;
  let result = marks.code ? `\`${markdownText(text)}\`` : markdownText(text);
  if (marks.href) result = `[${result}](${marks.href.replace(/\(/gu, "%28").replace(/\)/gu, "%29")})`;
  if (marks.bold) result = `**${result}**`;
  if (marks.background) result = `[[bg=${marks.background}]]${result}[[/bg]]`;
  if (marks.size) result = `[[size=${marks.size}]]${result}[[/size]]`;
  return result;
}

function isEditableBlock(node: ChildNode) {
  return node.nodeType === 1 && /^(?:P|DIV|H[1-6]|BLOCKQUOTE|PRE|TABLE|FIGURE|UL|OL)$/u.test((node as HTMLElement).tagName);
}

export function readEditableCodeText(root: ParentNode): string {
  const lines: string[] = [];
  let inline = "";

  for (const node of root.childNodes) {
    if (node.nodeType === 3) {
      inline += node.nodeValue ?? "";
    } else if (node.nodeType === 1) {
      const element = node as HTMLElement;
      if (isEditableBlock(node)) {
        if (inline) lines.push(inline);
        inline = "";
        lines.push(readEditableCodeText(element));
      } else if (element.tagName === "BR") {
        // A final BR is the browser's extra caret stop on an empty line.
        if (node.nextSibling) inline += "\n";
      } else {
        inline += readEditableCodeText(element);
      }
    }
  }

  if (inline) lines.push(inline);
  return lines.join("\n").replace(/\u00a0/gu, " ");
}

export function editableHtmlToRichText(root: HTMLElement, options: Pick<VisualOptions, "headingStyle" | "forumLinks" | "forumVipTopic"> = {}): string {
  const urlMedia = (element: HTMLElement) => {
    const label = (element.dataset.richUrlLabel ?? "").replace(/[\r\n[\]]/gu, " ");
    return `!${element.dataset.richUrlKind === "video" ? "video" : ""}[${label}](${element.dataset.richUrlSource})`;
  };
  function inline(nodes: NodeListOf<ChildNode> | ChildNode[], inherited: Marks = {}): string {
    const runs: Array<Run | string> = [];
    const add = (text: string, marks: Marks) => {
      const previous = runs.at(-1);
      if (previous && typeof previous !== "string" && JSON.stringify(previous.marks) === JSON.stringify(marks)) previous.text += text;
      else runs.push({ text, marks });
    };
    const walk = (node: ChildNode, parentMarks: Marks) => {
      if (node.nodeType === 3) { add((node.textContent ?? "").replace(/\u00a0/gu, " "), parentMarks); return; }
      if (node.nodeType !== 1) return;
      const element = node as HTMLElement;
      const tag = element.tagName.toLowerCase();
      if (["script", "style", "iframe", "object"].includes(tag)) return;
      if (element.dataset.richForumMedia) { runs.push(`[[media:${element.dataset.richForumMedia}]]`); return; }
      if (element.dataset.richUrlSource) {
        runs.push(`\n\n${urlMedia(element)}\n\n`);
        return;
      }
      if (tag === "br") { add("\n", {}); return; }
      const marks = { ...parentMarks };
      const weight = element.style.fontWeight;
      if (["b", "strong"].includes(tag) || weight === "bold" || Number(weight) >= 600) marks.bold = true;
      if (weight === "normal" || (weight && Number(weight) > 0 && Number(weight) < 600)) delete marks.bold;
      const fontSizes: Record<string, number> = { "1": 12, "2": 14, "3": 16, "4": 18, "5": 24, "6": 32, "7": 48 };
      const size = element.style.fontSize.endsWith("px") ? Number.parseFloat(element.style.fontSize) : tag === "font" ? fontSizes[element.getAttribute("size") ?? ""] : undefined;
      if (size) marks.size = Math.min(48, Math.max(12, Math.round(size)));
      const background = backgroundColor(element.style.backgroundColor) ?? (tag === "mark" ? "#fff3cd" : undefined);
      if (background) marks.background = background;
      if (tag === "a") {
        const href = safeRichTextHref(element.getAttribute("href") ?? "");
        if (href) {
          const vip = options.forumLinks && element.dataset.forumLink === "vip";
          const prefix = vip ? "vip:" : options.forumLinks && options.forumVipTopic ? "public:" : "";
          marks.href = prefix + (options.forumLinks ? href.replaceAll("|", "%7C") : href);
        }
      }
      if (tag === "code") marks.code = true;
      for (const child of element.childNodes) walk(child, marks);
    };
    for (const node of nodes) walk(node, inherited);
    return runs.map(run => typeof run === "string" ? run : formatRun(run)).join("");
  }
  function block(element: HTMLElement): string {
    const tag = element.tagName.toLowerCase();
    if (element.dataset.richUrlSource) return urlMedia(element);
    if (element.childNodes.length === 1 && element.firstChild?.nodeName === "BR") return "";
    if ((tag === "p" || tag === "div") && Array.from(element.childNodes).some(isEditableBlock)) return serialize(element.childNodes);
    if (tag === "pre") return `\`\`\`${element.dataset.codeInfo ?? ""}\n${readEditableCodeText(element)}\n\`\`\``;
    if (tag === "table") {
      const rows = Array.from(element.querySelectorAll("tr")).map(row => Array.from(row.querySelectorAll("th,td")).map(cell => inline(cell.childNodes).replace(/\n/gu, " ")));
      if (!rows.length) return "";
      const width = rows[0].length;
      return [rows[0], Array(width).fill("---"), ...rows.slice(1)].map(row => `| ${Array.from({ length: width }, (_, index) => row[index] ?? "").join(" | ")} |`).join("\n");
    }
    const content = inline(element.childNodes);
    if (/^h[1-6]$/u.test(tag)) return `${tag === "h1" || tag === "h2" ? options.headingStyle === "news" ? "##" : "#" : options.headingStyle === "news" ? "###" : "##"} ${content}`;
    if (tag === "blockquote") return content.split("\n").map(line => `> ${line}`).join("\n");
    if (element.dataset.richForumMedia) return inline([element]);
    return content;
  }
  function serialize(nodes: NodeListOf<ChildNode>) {
    const blocks: string[] = [];
    let pending: ChildNode[] = [];
    const flush = () => { if (pending.length) { blocks.push(inline(pending)); pending = []; } };
    for (const node of nodes) {
      if (isEditableBlock(node)) {
        flush();
        const element = node as HTMLElement;
        if (element.tagName === "UL" || element.tagName === "OL") {
          blocks.push(Array.from(element.children).map((item, index) => `${element.tagName === "OL" ? `${index + 1}.` : "-"} ${inline(item.childNodes)}`).join("\n"));
        } else blocks.push(block(element));
      } else pending.push(node);
    }
    flush();
    return blocks.join("\n");
  }
  return serialize(root.childNodes).replace(/^\n+|\n+$/gu, "");
}
