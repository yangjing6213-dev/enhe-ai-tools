import { normalizeMediaSrc } from "@/lib/media";

export type RichTextUrlMedia = { kind: "image" | "video"; src: string; originalSrc: string; label: string };

export function parseRichTextMediaLine(line: string): RichTextUrlMedia | null {
  const match = line.trim().match(/^!(video)?\[([^\]]*)\]\(([^)\s]+)\)$/u);
  if (!match) return null;
  const rawSrc = match[3];
  if (/[\\<>"'\u0000-\u0020\u007f]/u.test(rawSrc)) return null;
  if (/^https?:\/\//i.test(rawSrc)) {
    try {
      const url = new URL(rawSrc);
      if (!url.hostname || !["http:", "https:"].includes(url.protocol)) return null;
    } catch { return null; }
  } else if (!/^\/(?:api\/)?uploads\/[\w%./~-]+$/u.test(rawSrc)) return null;
  const src = normalizeMediaSrc(rawSrc);
  return src ? { kind: match[1] ? "video" : "image", src, originalSrc: rawSrc, label: match[2] } : null;
}

export function getRichTextMedia(content: string): RichTextUrlMedia[] {
  const items: RichTextUrlMedia[] = [];
  let inCode = false;
  for (const line of content.split(/\r?\n/u)) {
    if (/^```/u.test(line.trim())) { inCode = !inCode; continue; }
    if (inCode) continue;
    const media = parseRichTextMediaLine(line);
    if (media) items.push(media);
  }
  return items;
}

export function resolveRichTextMediaSrc(source: string, toolId?: string) {
  if (toolId) {
    try {
      const url = new URL(source);
      if (/\.cos\.[^.]+\.(?:myqcloud\.com|tencentcos\.cn)$/i.test(url.hostname)) {
        return `/api/product-content-media?toolId=${encodeURIComponent(toolId)}&src=${encodeURIComponent(source)}`;
      }
    } catch { /* Local uploads already use the upload API. */ }
  }
  return source;
}
