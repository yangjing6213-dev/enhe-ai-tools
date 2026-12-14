import { parseRichTextMediaLine } from "@/lib/rich-text-media";

export type RichTextInline =
  | { type: "text" | "code"; text: string }
  | { type: "media"; id: string }
  | { type: "bold" | "highlight"; children: RichTextInline[] }
  | { type: "size"; size: number; children: RichTextInline[] }
  | { type: "background"; color: string; children: RichTextInline[] }
  | { type: "link"; href: string | null; forumLink?: "vip" | "public"; children: RichTextInline[] };

export function safeRichTextHref(value: string) {
  const href = value.trim();
  if (!href || /[\u0000-\u0020\u007f"'<>\\]/u.test(href)) return null;
  if (/^https?:\/\//i.test(href)) {
    try { const url = new URL(href); return url.hostname && !url.username && !url.password ? href : null; }
    catch { return null; }
  }
  return href.startsWith("/") && !href.startsWith("//") ? href : null;
}

export function parseRichTextTarget(target: string): { href: string | null; forumLink?: "vip" | "public" } {
  const forumLink = target.startsWith("vip:") ? "vip" : target.startsWith("public:") ? "public" : undefined;
  const href = safeRichTextHref(forumLink ? target.slice(forumLink.length + 1) : target);
  return forumLink ? { href, forumLink } : { href };
}

export function parseRichTextInline(text: string, depth = 0): RichTextInline[] {
  if (depth > 12) return [{ type: "text", text }];
  const result: RichTextInline[] = [];
  const pattern = /\\([\\*\[\]`|])|\[\[media[:=]([a-zA-Z0-9_-]{1,100})\]\]|\[\[size=(\d{2})\]\]([\s\S]*?)\[\[\/size\]\]|\[\[bg=(#[0-9a-fA-F]{6})\]\]([\s\S]*?)\[\[\/bg\]\]|\*\*((?:\\[\s\S]|(?!\*\*)[^\\])+?)\*\*|==([\s\S]+?)==|`((?:\\[\s\S]|[^`\\])+)`|\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)/gu;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) result.push({ type: "text", text: text.slice(cursor, match.index) });
    const child = (value: string) => parseRichTextInline(value, depth + 1);
    if (match[1]) result.push({ type: "text", text: match[1] });
    else if (match[2]) result.push({ type: "media", id: match[2] });
    else if (match[3]) result.push({ type: "size", size: Math.min(48, Math.max(12, Number(match[3]))), children: child(match[4]) });
    else if (match[5]) {
      const color = match[5].toLowerCase();
      if (["#fff3cd", "#dbeafe", "#fce7f3"].includes(color)) result.push({ type: "background", color, children: child(match[6]) });
      else result.push(...child(match[6]));
    } else if (match[7]) result.push({ type: "bold", children: child(match[7]) });
    else if (match[8]) result.push({ type: "highlight", children: child(match[8]) });
    else if (match[9]) result.push({ type: "code", text: match[9].replace(/\\([\\*\[\]`|])/gu, "$1") });
    else if (match[10]) result.push({ type: "link", ...parseRichTextTarget(match[11]), children: child(match[10]) });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) result.push({ type: "text", text: text.slice(cursor) });
  return result;
}

export type RichTextBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "quote"; text: string }
  | { type: "code"; text: string; info?: string }
  | { type: "table"; rows: string[][] }
  | { type: "media"; id: string }
  | { type: "url-media"; kind: "image" | "video"; src: string; originalSrc: string; label: string };

function parseTableRow(line: string) {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return null;
  const cells: string[] = [];
  let cell = "";
  let escaped = false;
  for (const character of trimmed) {
    if (character === "|" && !escaped) { cells.push(cell.trim()); cell = ""; }
    else cell += character;
    escaped = character === "\\" ? !escaped : false;
  }
  cells.push(cell.trim());
  if (trimmed.startsWith("|")) cells.shift();
  if (trimmed.endsWith("|") && cells.at(-1) === "") cells.pop();
  return cells;
}

function parseUrlMedia(line: string): Extract<RichTextBlock, { type: "url-media" }> | null {
  const media = parseRichTextMediaLine(line);
  return media ? { type: "url-media", ...media } : null;
}

function isProseLine(line: string) {
  if (/^\s|[{}<>=\x60]/u.test(line)) return false;
  const sentence = line.replace(/^(?:\d+(?:[–-]\d+)?秒[：:]|(?:\d+[.)、]|[-*])\s*)\s*/u, "");
  if (/^\p{Script=Han}/u.test(sentence)) {
    return (sentence.match(/\p{Script=Han}/gu)?.length ?? 0) >= 12 && /[。！？；，]/u.test(sentence);
  }
  return /^[A-Za-z].*[.!?]$/u.test(sentence.trimEnd()) && (sentence.match(/\b[A-Za-z]{2,}\b/gu)?.length ?? 0) >= 7;
}

function restoreLegacyCodeSpacing(lines: string[], heading: string) {
  const text = lines.join("\n");
  const longGap = /(?<=\S)([ \t]*)\n(?:[ \t]*\n){3,}(?=[ \t]*\S)/gu;
  const gaps = [...text.matchAll(longGap)];
  if (!gaps.length) return text;

  const visibleLines = lines.filter(line => line.trim());
  const firstLine = visibleLines[0] ?? "";
  const startsWithProse = isProseLine(firstLine);
  const proseCount = visibleLines.filter(isProseLine).length;
  const isProse = startsWithProse && proseCount >= 2 && proseCount * 2 >= visibleLines.length;
  const isKnownPrompt = /^(?:提示词模板|提示词)[：:]?$/u.test(heading) && visibleLines.every(line => /^\S.*[。！？；，：]/u.test(line));
  if (isKnownPrompt || isProse) return text.replace(longGap, "$1\n\n");

  // Historical prompt templates and Windows launchers show repeated saves with exactly five line breaks.
  const startsWithTitle = /^《[^》]+》$/u.test(firstLine.trimEnd());
  const isBatchLauncher = /^@echo off\s*$/iu.test(firstLine);
  const repeatedGaps = gaps.filter(gap => gap[0].split("\n").length === 6).length;
  const isPromptTemplate = /提示词|\bprompts?\b/iu.test(heading) && proseCount >= 4 && repeatedGaps * 2 >= visibleLines.length;
  if (repeatedGaps >= (isBatchLauncher ? 10 : 4) && (startsWithProse || startsWithTitle || isBatchLauncher || isPromptTemplate)) {
    return text.replace(longGap, (gap, trailingSpaces: string) => gap.split("\n").length === 6 ? trailingSpaces + "\n\n" : gap);
  }
  return text;
}

export function parseRichTextBlocks(content: string, allowUrlMedia: boolean, headingStyle: "forum" | "news" = "forum"): RichTextBlock[] {
  const blocks: RichTextBlock[] = [];
  const paragraph: string[] = [];
  const code: string[] = [];
  let inCode = false;
  let codeInfo = "";
  let previousCodeHeading = "";
  const flushCode = () => {
    const text = codeInfo ? code.join("\n") : restoreLegacyCodeSpacing(code, previousCodeHeading);
    blocks.push({ type: "code", text, ...(codeInfo ? { info: codeInfo } : {}) });
    code.length = 0;
  };
  const flushParagraph = () => {
    const text = paragraph.join("\n").trim();
    if (text) blocks.push({ type: "paragraph", text });
    paragraph.length = 0;
  };

  const lines = content.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^```/.test(line.trim())) {
      if (inCode) {
        flushCode();
        inCode = false;
      } else {
        flushParagraph();
        codeInfo = line.trim().slice(3).trim();
        const previous = blocks.at(-1);
        const heading = previous?.type === "heading" || previous?.type === "paragraph" ? previous.text.split("\n").at(-1) : "";
        previousCodeHeading = heading?.replace(/\*\*/gu, "").trim() ?? "";
        inCode = true;
      }
      continue;
    }
    if (inCode) { code.push(line); continue; }
    const urlMedia = allowUrlMedia ? parseUrlMedia(line) : null;
    if (urlMedia) {
      flushParagraph();
      blocks.push(urlMedia);
      continue;
    }
    const headers = parseTableRow(line);
    const divider = parseTableRow(lines[index + 1] ?? "");
    if (headers?.length && divider?.length === headers.length && divider.every((cell) => /^:?-{3,}:?$/u.test(cell))) {
      flushParagraph();
      const rows = [headers];
      let rowIndex = index + 2;
      while (rowIndex < lines.length && lines[rowIndex].trim()) {
        const cells = parseTableRow(lines[rowIndex]);
        if (!cells) break;
        rows.push([...cells.slice(0, headers.length), ...Array(Math.max(0, headers.length - cells.length)).fill("")]);
        rowIndex += 1;
      }
      blocks.push({ type: "table", rows });
      index = rowIndex - 1;
      continue;
    }
    if (!line.trim()) { flushParagraph(); continue; }
    const media = line.trim().match(/^\[\[media[:=]([a-zA-Z0-9_-]{1,100})\]\]$/u);
    const heading = line.match(headingStyle === "news" ? /^(#{2,3})\s+(.+)$/u : /^(#{1,2})\s+(.+)$/u);
    const quote = line.match(/^>\s+(.+)$/u);
    if (media) { flushParagraph(); blocks.push({ type: "media", id: media[1] }); }
    else if (heading) { flushParagraph(); blocks.push({ type: "heading", level: heading[1].length === (headingStyle === "news" ? 2 : 1) ? 2 : 3, text: heading[2] }); }
    else if (quote) { flushParagraph(); blocks.push({ type: "quote", text: quote[1] }); }
    else paragraph.push(line);
  }
  if (inCode) flushCode();
  flushParagraph();
  return blocks;
}
