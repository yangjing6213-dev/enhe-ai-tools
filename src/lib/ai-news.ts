import { isWeakSeoSlug, slugify } from "@/lib/admin-form";
import type { Locale } from "@/lib/dictionaries";
import { normalizeMediaSrc } from "@/lib/media";
import { buildLocalePath } from "@/lib/seo";

export type NewsSort = "latest" | "hot" | "featured";

export type NewsSearchFilters = {
  q?: string;
  category?: string;
  tag?: string;
  sort: NewsSort;
  page: number;
  pageSize: number;
  skip: number;
};

export type NewsTocItem = {
  id: string;
  level: 2 | 3;
  title: string;
};

export type NewsInlinePart =
  | { type: "text"; text: string }
  | { type: "link"; href: string; text: string; parts?: NewsInlinePart[] }
  | { type: "bold"; text: string; parts?: NewsInlinePart[] }
  | { type: "code"; text: string }
  | { type: "size"; size: number; text: string; parts?: NewsInlinePart[] }
  | { type: "background"; color: string; text: string; parts?: NewsInlinePart[] };

type NewsTableCell = string | { parts: NewsInlinePart[] };

export type NewsContentBlock =
  | { type: "heading"; level: 2 | 3; id: string; text: string; parts?: NewsInlinePart[] }
  | { type: "paragraph"; text?: string; parts?: NewsInlinePart[] }
  | { type: "image"; src: string; alt: string; caption?: string }
  | { type: "video"; src: string; label: string }
  | {
      type: "list";
      ordered: boolean;
      items: Array<string | { parts: NewsInlinePart[] }>;
    }
  | { type: "quote"; text: string; parts?: NewsInlinePart[] }
  | { type: "table"; headers: NewsTableCell[]; rows: NewsTableCell[][] }
  | { type: "code"; language?: string; code: string };

export const newsPageSize = 9;
const maxNewsQueryOffset = 2_147_483_647;
const maxNewsPaginationPage =
  Math.floor(maxNewsQueryOffset / newsPageSize) + 1;

export function getNewsPageCount(total: number) {
  return Math.max(1, Math.ceil(Math.max(0, total) / newsPageSize));
}

export function parseNewsPaginationPage(value: string) {
  if (!/^[1-9]\d*$/.test(value)) return null;

  const page = Number(value);
  return isNewsPaginationPageQueryable(page) ? page : null;
}

export function isNewsPaginationPageQueryable(page: number) {
  return (
    Number.isSafeInteger(page) &&
    page >= 1 &&
    page <= maxNewsPaginationPage
  );
}

export function getNewsPaginationLocales(page: number, englishTotal: number) {
  return page <= getNewsPageCount(englishTotal)
    ? (["zh", "en"] as const)
    : (["zh"] as const);
}

export function isNewsPaginationPageInRange(page: number, total: number) {
  return (
    isNewsPaginationPageQueryable(page) &&
    page >= 2 &&
    page <= getNewsPageCount(total)
  );
}

export function hasActiveNewsFilters(
  filters: Pick<NewsSearchFilters, "q" | "category" | "tag" | "sort">,
) {
  return Boolean(
    filters.q ||
      filters.category ||
      filters.tag ||
      filters.sort !== "latest",
  );
}

export function resolveNewsSlug({
  title,
  slugInput,
  fallbackSeed,
}: {
  title: string;
  slugInput?: string | null;
  fallbackSeed: string;
}) {
  const manualSlug = slugInput ? slugify(slugInput) : "";
  if (manualSlug) return manualSlug;

  const titleSlug = slugify(title);
  if (titleSlug) return titleSlug;

  return `news-${slugify(fallbackSeed) || "item"}`;
}

// The original URLs are permanent redirects to other articles. Give the
// underlying records their own stable URLs, including in CMS revalidation.
export const restoredAiNewsSlugs: Readonly<Record<string, string>> = {
  "ai-3": "local-ai-deployment-hardware-guide",
  "ai-7-2": "ai-agent-read-only-audit-workflow",
};

export function resolveAiNewsCanonicalSlug({
  slug,
  title,
  englishTitle,
}: {
  slug: string;
  title: string;
  englishTitle?: string | null;
}) {
  const normalizedSlug = slugify(slug);
  if (Object.hasOwn(restoredAiNewsSlugs, normalizedSlug)) {
    return restoredAiNewsSlugs[normalizedSlug];
  }
  if (!isWeakSeoSlug(normalizedSlug)) {
    return normalizedSlug;
  }

  const englishSlug = slugify(englishTitle ?? "");
  if (englishSlug && englishSlug !== normalizedSlug) {
    return englishSlug;
  }

  const titleSlug = slugify(title);
  if (titleSlug && titleSlug !== normalizedSlug) {
    return titleSlug;
  }

  return normalizedSlug;
}

function normalizeStringParam(value: string | undefined) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

export function parseNewsSearchParams(
  params: Record<string, string | undefined>,
): NewsSearchFilters {
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const sort =
    params.sort === "hot" || params.sort === "featured"
      ? params.sort
      : "latest";

  return {
    q: normalizeStringParam(params.q),
    category: normalizeStringParam(params.category),
    tag: normalizeStringParam(params.tag),
    sort,
    page,
    pageSize: newsPageSize,
    skip: isNewsPaginationPageQueryable(page)
      ? (page - 1) * newsPageSize
      : 0,
  };
}

const aiNewsLocaleQueryKeys = ["q", "category", "tag", "sort", "page"] as const;
const aiNewsPaginationLocaleQueryKeys = ["q", "category", "tag", "sort"] as const;

export function buildAiNewsLanguageHrefs(
  params: Record<string, string | undefined>,
) {
  const query = new URLSearchParams();
  for (const key of aiNewsLocaleQueryKeys) {
    const value = String(params[key] ?? "").trim();
    if (value) query.set(key, value);
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  return {
    zh: `${buildLocalePath("/ai-news", "zh")}${suffix}`,
    en: `${buildLocalePath("/ai-news", "en")}${suffix}`,
  } as const;
}

export function buildAiNewsPaginationLanguageHrefs(
  page: number,
  params: Record<string, string | undefined>,
  fallbackLocale?: Locale,
) {
  const query = new URLSearchParams();
  for (const key of aiNewsPaginationLocaleQueryKeys) {
    const value = String(params[key] ?? "").trim();
    if (value) query.set(key, value);
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const path = `/ai-news/page/${page}`;
  return {
    zh: `${buildLocalePath(fallbackLocale === "zh" ? "/ai-news" : path, "zh")}${suffix}`,
    en: `${buildLocalePath(fallbackLocale === "en" ? "/ai-news" : path, "en")}${suffix}`,
  } as const;
}

export function escapeNewsText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHeadingPrefix(line: string) {
  return line.replace(/^#{2,3}\s+/, "").trim();
}

export function extractNewsTableOfContents(content: string): NewsTocItem[] {
  let count = 0;
  let hasSection = false;
  let inCode = false;
  return content
    .split(/\r?\n/)
    .map((line) => {
      if (/^```/u.test(line)) { inCode = !inCode; return null; }
      if (inCode) return null;
      const match = line.match(/^(##|###)\s+(.+)$/);
      if (!match) return null;
      count += 1;
      if (match[1] === "##") hasSection = true;
      return {
        id: `section-${count}`,
        level: hasSection && match[1] === "###" ? 3 : 2,
        title: parseInlineParts(stripHeadingPrefix(line)).map((part) => part.text).join("")
          .replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&amp;/gu, "&"),
      } satisfies NewsTocItem;
    })
    .filter((item): item is NewsTocItem => Boolean(item));
}

const aiNewsSectionHeadingAliases = {
  faq: ["faq", "faq 常见问题", "frequently asked questions", "common questions", "常见问题", "常见问答"],
  keyTakeaways: ["key takeaways", "key points", "highlights", "本文核心看点", "核心看点", "关键要点", "核心要点"],
  relatedTools: [
    "related tools",
    "tools you may use",
    "related tools and tutorials",
    "tools and tutorials",
    "相关工具",
    "你可能会用到这些工具",
    "相关工具 教程",
    "相关工具与教程",
    "有哪些相关工具或教程",
  ],
  relatedTutorials: [
    "related tutorials",
    "related tools and tutorials",
    "tools and tutorials",
    "相关教程",
    "相关工具 教程",
    "相关工具与教程",
    "有哪些相关工具或教程",
  ],
  sources: ["sources", "references", "source references", "参考来源", "资料来源", "来源"],
  summary: ["summary", "conclusion", "总结", "结论"],
  tableOfContents: ["table of contents", "contents", "article contents", "文章目录", "目录"],
} as const;

function normalizeAiNewsSectionHeading(value: string) {
  return value
    .toLowerCase()
    .replace(/<[^>]*>/g, " ")
    .replace(/[`*_~]/g, "")
    .replace(/&(?:amp;)?/g, " and ")
    .replace(/[：:!?！？。.、,，;；/|｜\-–—()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectAiNewsEmbeddedSections(content: string) {
  const headings = new Set(
    extractNewsTableOfContents(content).map((item) =>
      normalizeAiNewsSectionHeading(item.title),
    ),
  );
  const hasAlias = (aliases: readonly string[]) =>
    aliases.some((alias) =>
      [...headings].some(
        (heading) => heading === alias || heading.startsWith(`${alias} `),
      ),
    );

  return {
    faq: hasAlias(aiNewsSectionHeadingAliases.faq),
    keyTakeaways: hasAlias(aiNewsSectionHeadingAliases.keyTakeaways),
    relatedTools: hasAlias(aiNewsSectionHeadingAliases.relatedTools),
    relatedTutorials: hasAlias(aiNewsSectionHeadingAliases.relatedTutorials),
    sources: hasAlias(aiNewsSectionHeadingAliases.sources),
    summary: hasAlias(aiNewsSectionHeadingAliases.summary),
    tableOfContents: hasAlias(aiNewsSectionHeadingAliases.tableOfContents),
  };
}

function pushParagraph(lines: string[], blocks: NewsContentBlock[]) {
  const text = lines.join(" ").trim();
  if (text) blocks.push(inlineTextBlock(text));
  lines.length = 0;
}

function pushList(
  items: string[],
  ordered: boolean,
  blocks: NewsContentBlock[],
) {
  if (!items.length) return;
  blocks.push({ type: "list", ordered, items: items.map(inlineListItem) });
  items.length = 0;
}

function isHttpNewsMediaUrl(value: string) {
  return /^https?:\/\//i.test(value.trim());
}

function parseMarkdownMedia(line: string): NewsContentBlock | null {
  const match = line.match(/^!(video)?\[([^\]]*)\]\((\S+?)(?:\s+"([^"]+)")?\)$/);
  if (!match) return null;

  const rawSrc = match[3].trim();
  if (!isHttpNewsMediaUrl(rawSrc) && !/^\/(?:api\/)?uploads\/[\w%./~-]+$/u.test(rawSrc)) return null;
  if (/[\\<>"']/u.test(rawSrc)) return null;
  const src = normalizeMediaSrc(rawSrc);
  if (!src) return null;

  const alt = match[2].trim();
  if (match[1]) return { type: "video", src, label: alt };
  const caption = match[4]?.trim();
  return {
    type: "image" as const,
    src,
    alt,
    ...(caption ? { caption: escapeNewsText(caption) } : {}),
  };
}

function normalizeInternalNewsHref(href: string) {
  const trimmed = href.trim();
  if (/^https:\/\/www\.enhe-tech\.com\.cn\//i.test(trimmed)) {
    return trimmed.replace(/^https:\/\/www\.enhe-tech\.com\.cn/i, "") || "/";
  }
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (/[\s"'<>]/.test(trimmed)) return null;
  return trimmed;
}

function normalizeNewsHref(value: string) {
  const href = value.trim();
  if (!href || /[\s"'<>]/u.test(href)) return null;
  const internal = normalizeInternalNewsHref(href);
  if (internal) return internal;
  return /^https?:\/\//i.test(href) ? href : null;
}

function unescapeNewsInlineLiterals(value: string) {
  return value.replace(/\\([\\*\[\]`|])/gu, "$1");
}

function parseInlineParts(value: string, depth = 0): NewsInlinePart[] {
  if (depth >= 12) return [{ type: "text", text: escapeNewsText(value) }];
  const parts: NewsInlinePart[] = [];
  const pattern = /\\([\\*\[\]`|])|\*\*((?:\\[\s\S]|(?!\*\*)[^\\])+?)\*\*|\[\[size=(\d{2})\]\]([\s\S]*?)\[\[\/size\]\]|\[\[bg=(#[0-9a-fA-F]{6})\]\]([\s\S]*?)\[\[\/bg\]\]|\[((?:\\[\s\S]|[^\]\\])+)\]\(([^)\s]+)\)|`((?:\\[\s\S]|[^`\\])+)`/gu;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value))) {
    const before = value.slice(cursor, match.index);
    if (before) parts.push({ type: "text", text: escapeNewsText(before) });

    const nested = (inner: string) => {
      const children = parseInlineParts(inner, depth + 1);
      return { text: children.map((part) => part.text).join(""), ...(hasInlineFormatting(children) ? { parts: children } : {}) };
    };
    if (match[1]) parts.push({ type: "text", text: escapeNewsText(match[1]) });
    else if (match[2]) parts.push({ type: "bold", ...nested(match[2]) });
    else if (match[3]) {
      const size = Number(match[3]);
      parts.push(size >= 12 && size <= 48
        ? { type: "size", size, ...nested(match[4]) }
        : { type: "text", text: escapeNewsText(unescapeNewsInlineLiterals(match[4])) });
    } else if (match[5]) {
      const color = match[5].toLowerCase();
      parts.push(["#fff3cd", "#dbeafe", "#fce7f3"].includes(color)
        ? { type: "background", color, ...nested(match[6]) }
        : { type: "text", text: escapeNewsText(unescapeNewsInlineLiterals(match[6])) });
    } else if (match[7]) {
      const href = normalizeNewsHref(match[8]);
      const text = match[7].trim();
      parts.push(href && text
        ? { type: "link", href, ...nested(text) }
        : { type: "text", text: escapeNewsText(unescapeNewsInlineLiterals(text || match[0])) });
    } else if (match[9]) parts.push({ type: "code", text: escapeNewsText(unescapeNewsInlineLiterals(match[9])) });
    cursor = pattern.lastIndex;
  }

  const rest = value.slice(cursor);
  if (rest) parts.push({ type: "text", text: escapeNewsText(rest) });
  return parts.length ? parts : [{ type: "text", text: escapeNewsText(value) }];
}

function hasInlineFormatting(parts: NewsInlinePart[]) {
  return parts.some((part) => part.type !== "text");
}

function inlineTextBlock(
  value: string,
): Extract<NewsContentBlock, { type: "paragraph" }> {
  const parts = parseInlineParts(value);
  return hasInlineFormatting(parts)
    ? { type: "paragraph", parts }
    : { type: "paragraph", text: parts.map((part) => part.text).join("") };
}

function inlineListItem(value: string): string | { parts: NewsInlinePart[] } {
  const parts = parseInlineParts(value);
  return hasInlineFormatting(parts)
    ? { parts }
    : parts.map((part) => part.text).join("");
}

function newsInlineContent(value: string): { text: string; parts?: NewsInlinePart[] } {
  const parts = parseInlineParts(value);
  return { text: parts.map((part) => part.text).join(""), ...(hasInlineFormatting(parts) ? { parts } : {}) };
}

function parseNewsTableRow(value: string) {
  const trimmed = value.trim();
  if (!trimmed.includes("|")) return null;
  const cells: string[] = [];
  let cell = "";
  let escaped = false;
  let trailingDelimiter = false;
  for (const character of trimmed) {
    if (character === "|" && !escaped) {
      cells.push(cell.trim()); cell = ""; trailingDelimiter = true;
      continue;
    }
    trailingDelimiter = false;
    cell += character;
    escaped = character === "\\" ? !escaped : false;
  }
  cells.push(cell.trim());
  if (trimmed.startsWith("|")) cells.shift();
  if (trailingDelimiter) cells.pop();
  return cells;
}

export function renderNewsContentBlocks(content: string): NewsContentBlock[] {
  const blocks: NewsContentBlock[] = [];
  const paragraphLines: string[] = [];
  const listItems: string[] = [];
  let currentListOrdered = false;
  let headingCount = 0;
  let hasSection = false;
  let inCode = false;
  let codeLanguage = "";
  const codeLines: string[] = [];

  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trimEnd();
    const codeFence = line.match(/^```(.*)$/);
    if (codeFence) {
      if (inCode) {
        blocks.push({
          type: "code",
          language: codeLanguage || undefined,
          code: codeLines.join("\n"),
        });
        codeLines.length = 0;
        codeLanguage = "";
        inCode = false;
      } else {
        pushParagraph(paragraphLines, blocks);
        pushList(listItems, currentListOrdered, blocks);
        codeLanguage = codeFence[1].trim();
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const headers = parseNewsTableRow(line);
    const divider = parseNewsTableRow(lines[index + 1] ?? "");
    if (headers?.length && divider?.length === headers.length && divider.every((cell) => /^:?-{3,}:?$/u.test(cell))) {
      pushParagraph(paragraphLines, blocks);
      pushList(listItems, currentListOrdered, blocks);
      const rows: NewsTableCell[][] = [];
      let rowIndex = index + 2;
      while (rowIndex < lines.length && lines[rowIndex].trim()) {
        const cells = parseNewsTableRow(lines[rowIndex]);
        if (!cells) break;
        const normalized = [...cells.slice(0, headers.length), ...Array(Math.max(0, headers.length - cells.length)).fill("")];
        rows.push(normalized.map(inlineListItem));
        rowIndex += 1;
      }
      blocks.push({ type: "table", headers: headers.map(inlineListItem), rows });
      index = rowIndex - 1;
      continue;
    }

    if (!line.trim()) {
      pushParagraph(paragraphLines, blocks);
      pushList(listItems, currentListOrdered, blocks);
      continue;
    }

    const heading = line.match(/^(##|###)\s+(.+)$/);
    if (heading) {
      pushParagraph(paragraphLines, blocks);
      pushList(listItems, currentListOrdered, blocks);
      headingCount += 1;
      if (heading[1] === "##") hasSection = true;
      blocks.push({
        type: "heading",
        level: hasSection && heading[1] === "###" ? 3 : 2,
        id: `section-${headingCount}`,
        ...newsInlineContent(stripHeadingPrefix(line)),
      });
      continue;
    }

    const media = parseMarkdownMedia(line.trim());
    if (media) {
      pushParagraph(paragraphLines, blocks);
      pushList(listItems, currentListOrdered, blocks);
      blocks.push(media);
      continue;
    }

    const unordered = line.match(/^[-*]\s+(.+)$/);
    const ordered = line.match(/^\d+\.\s+(.+)$/);
    if (unordered || ordered) {
      pushParagraph(paragraphLines, blocks);
      const nextOrdered = Boolean(ordered);
      if (listItems.length && currentListOrdered !== nextOrdered) {
        pushList(listItems, currentListOrdered, blocks);
      }
      currentListOrdered = nextOrdered;
      listItems.push((unordered?.[1] ?? ordered?.[1] ?? "").trim());
      continue;
    }

    const quote = line.match(/^>\s+(.+)$/);
    if (quote) {
      pushParagraph(paragraphLines, blocks);
      pushList(listItems, currentListOrdered, blocks);
      blocks.push({ type: "quote", ...newsInlineContent(quote[1]) });
      continue;
    }

    pushList(listItems, currentListOrdered, blocks);
    paragraphLines.push(line.trim());
  }

  if (inCode) {
    blocks.push({
      type: "code",
      language: codeLanguage || undefined,
      code: codeLines.join("\n"),
    });
  }
  pushParagraph(paragraphLines, blocks);
  pushList(listItems, currentListOrdered, blocks);

  return blocks;
}

const hanCharacterPattern = /\p{Script=Han}/gu;
const hanSequencePattern = /\p{Script=Han}+/gu;
const englishAndHanCharacterPattern = /[A-Za-z]|\p{Script=Han}/gu;
const englishWordPattern = /[A-Za-z][A-Za-z0-9'+-]*/g;
export const maxIncidentalEnglishNewsHanCharacters = 8;
export const maxEnglishNewsHanCharacterRatio = 0.05;

function normalizeEnglishCandidate(value: string | null | undefined) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function countEnglishWords(value: string) {
  return value.match(englishWordPattern)?.length ?? 0;
}

function hasAcceptableEnglishNewsHanMix(
  value: string,
  allowLongHanSequence = false,
) {
  const hanCharacterCount = value.match(hanCharacterPattern)?.length ?? 0;
  const hasOversizedHanSequence = (value.match(hanSequencePattern) ?? []).some(
    (sequence) => Array.from(sequence).length > maxIncidentalEnglishNewsHanCharacters,
  );
  if (!allowLongHanSequence && hasOversizedHanSequence) return false;
  if (hanCharacterCount <= maxIncidentalEnglishNewsHanCharacters) return true;

  const comparableCharacterCount =
    value.match(englishAndHanCharacterPattern)?.length ?? 0;
  return (
    comparableCharacterCount > 0 &&
    hanCharacterCount / comparableCharacterCount <=
      maxEnglishNewsHanCharacterRatio
  );
}

export function isUsableEnglishNewsText(
  value: string | null | undefined,
  minimumWords: number,
  allowLongHanSequence = false,
) {
  const normalized = normalizeEnglishCandidate(value);
  if (
    !normalized ||
    !hasAcceptableEnglishNewsHanMix(normalized, allowLongHanSequence)
  ) {
    return false;
  }
  return countEnglishWords(normalized) >= minimumWords;
}

export function isEnglishNewsArticleIndexable(article: {
  englishTitle?: string | null;
  englishSummary?: string | null;
  englishContent?: string | null;
}) {
  const title = normalizeEnglishCandidate(article.englishTitle);
  const summary = normalizeEnglishCandidate(article.englishSummary);
  const content = normalizeEnglishCandidate(article.englishContent);

  return (
    title.length >= 12 &&
    summary.length >= 80 &&
    content.length >= 800 &&
    isUsableEnglishNewsText(title, 3) &&
    isUsableEnglishNewsText(summary, 8) &&
    isUsableEnglishNewsText(content, 150, true)
  );
}

export function resolveLocalizedNewsContent(
  sourceContent: string,
  localizedContent: string | null | undefined,
  locale: "zh" | "en",
) {
  if (locale !== "en") return sourceContent;

  const normalizedLocalizedContent = localizedContent?.trim();
  return normalizedLocalizedContent || sourceContent;
}

function looksLikeDateOnlyDescription(value: string) {
  const text = value.trim();
  return (
    /^\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?$/.test(text) ||
    /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(text) ||
    /^\d{1,2} [A-Z][a-z]+ \d{4}$/.test(text)
  );
}

function looksLikeGenericAiNewsDescription(value: string) {
  const text = value.toLowerCase().replace(/\s+/g, " ").trim();
  return (
    text ===
      "live in symbiosis with ai, awaken in this era, and define the future through creation." ||
    text.includes("live in symbiosis with ai, awaken in this era") ||
    text.includes("define the future through creation") ||
    text.includes("enhe ai helps users apply ai to real tasks") ||
    text.includes("work faster, create content, organize material")
  );
}

function isValidAiNewsMetaDescription(value: string, minLength: number) {
  return (
    value.length >= minLength &&
    !looksLikeDateOnlyDescription(value) &&
    !looksLikeGenericAiNewsDescription(value)
  );
}

function normalizeAiNewsMetaCandidate(value: string | null | undefined) {
  return String(value ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function looksLikeGeneratedAiNewsDescriptionFallback(value: string) {
  return (
    /阅读\s+ENHE AI\s+对/u.test(value) ||
    /ENHE AI梳理关键事实/u.test(value) ||
    /Read ENHE AI's analysis of/i.test(value) ||
    /ENHE AI summarizes (?:the )?key facts/i.test(value)
  );
}

export function resolveAiNewsMetadataTitle({
  seoTitle,
  englishSeoTitle,
  localizedTitle,
  locale,
}: {
  seoTitle?: string | null;
  englishSeoTitle?: string | null;
  localizedTitle: string;
  locale: "zh" | "en";
}) {
  const preferred = locale === "en" ? englishSeoTitle : seoTitle;
  const normalized = normalizeAiNewsMetaCandidate(preferred);
  // A shared question without its subtitle can collapse several distinct guides.
  if (locale === "en" && /^How to /i.test(normalized) && localizedTitle.startsWith(normalized + ": ")) {
    return localizedTitle;
  }
  return normalized || localizedTitle;
}

export function resolveAiNewsMetaDescription(
  candidates: Array<string | null | undefined>,
  fallback: string,
  minLength = 24,
) {
  const validCandidate = candidates
    .map((candidate) => normalizeAiNewsMetaCandidate(candidate))
    .find((candidate) => isValidAiNewsMetaDescription(candidate, minLength));
  const normalizedFallback = normalizeAiNewsMetaCandidate(fallback);
  const validFallback = isValidAiNewsMetaDescription(normalizedFallback, minLength)
    ? normalizedFallback
    : "";

  if (!validCandidate) return truncateAiNewsMetaDescription(validFallback, 150);

  if (looksLikeGeneratedAiNewsDescriptionFallback(validFallback)) {
    return truncateAiNewsMetaDescription(validCandidate, 150);
  }

  const targetLength = /[\u4e00-\u9fff]/.test(validCandidate) ? 70 : 110;
  if (validCandidate.length >= targetLength || validFallback.length < targetLength) {
    return truncateAiNewsMetaDescription(validCandidate, 150);
  }

  if (validFallback.includes(validCandidate)) {
    return truncateAiNewsMetaDescription(validFallback, 150);
  }

  if (validCandidate.includes(validFallback)) {
    return truncateAiNewsMetaDescription(validCandidate, 150);
  }

  return truncateAiNewsMetaDescription(`${validCandidate} ${validFallback}`, 150);
}

export function buildAiNewsDescriptionFallback({
  title,
  categoryName,
  locale,
}: {
  title: string;
  categoryName?: string | null;
  locale: "zh" | "en";
}) {
  const normalizedTitle = normalizeAiNewsMetaCandidate(title);
  const normalizedCategory = normalizeAiNewsMetaCandidate(categoryName);

  if (locale === "en") {
    const topic = normalizedCategory
      ? `${normalizedCategory} topic`
      : "AI trend";
    return truncateAiNewsMetaDescription(
      `${normalizedTitle || topic}. ENHE AI summarizes key facts, practical impact, risks, and next steps.`,
      150,
    );
  }

  const topic = normalizedCategory ? `“${normalizedCategory}”方向` : "AI趋势";
  return truncateAiNewsMetaDescription(
    `${normalizedTitle || topic}：ENHE AI梳理关键事实、来源线索、实际影响、适用场景、相关工具、风险边界与下一步行动，帮助普通AI用户节省筛选时间，并快速判断是否值得关注、如何用于真实任务。`,
    150,
  );
}

const asciiTokenCharacterPattern = /[A-Za-z0-9'._+#/@?%=&~:\-]/;
const danglingEnglishStopwords = new Set([
  "a",
  "an",
  "and",
  "about",
  "across",
  "after",
  "against",
  "as",
  "at",
  "around",
  "before",
  "between",
  "by",
  "during",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "or",
  "over",
  "the",
  "through",
  "to",
  "toward",
  "towards",
  "under",
  "upon",
  "versus",
  "via",
  "vs",
  "with",
  "within",
  "without",
]);
const danglingChineseTitleEndings = [
  "以及",
  "关于",
  "基于",
  "通过",
  "与",
  "和",
  "及",
  "或",
  "对",
  "从",
  "向",
  "在",
  "为",
  "由",
  "至",
  "到",
  "跟",
] as const;

function isAsciiTokenCharacter(value: string | undefined) {
  return Boolean(value && asciiTokenCharacterPattern.test(value));
}

function findAsciiTokenSafeEnd(value: string, maxLength: number) {
  let end = maxLength;
  if (
    isAsciiTokenCharacter(value.charAt(end - 1)) &&
    isAsciiTokenCharacter(value.charAt(end))
  ) {
    while (end > 0 && isAsciiTokenCharacter(value.charAt(end - 1))) {
      end -= 1;
    }
  }
  return end;
}

function trimDanglingEnglishStopwords(value: string) {
  let trimmed = value.trim();

  while (trimmed) {
    const match = trimmed.match(/(?:^|\s)([A-Za-z]+)$/);
    if (!match || !danglingEnglishStopwords.has(match[1].toLowerCase())) break;
    const next = trimmed.slice(0, match.index).trimEnd();
    if (!next) break;
    trimmed = next;
  }

  return trimmed;
}

function trimDanglingTitleWords(value: string) {
  let trimmed = trimDanglingEnglishStopwords(value);

  while (trimmed) {
    const ending = danglingChineseTitleEndings.find((word) =>
      trimmed.endsWith(word),
    );
    if (!ending) break;
    const next = trimmed.slice(0, -ending.length).trimEnd();
    if (!next) break;
    trimmed = next;
  }

  return trimmed;
}

export function truncateAiNewsMetaDescription(value: string, maxLength: number) {
  const normalized = normalizeAiNewsMetaCandidate(value);
  if (normalized.length <= maxLength) return normalized;
  if (maxLength <= 0) return "";

  const end = findAsciiTokenSafeEnd(normalized, maxLength);
  if (end === 0) {
    const firstWhitespace = normalized.search(/\s/);
    if (firstWhitespace > 0) {
      const remainder = normalized.slice(firstWhitespace).trim();
      if (remainder) {
        return truncateAiNewsMetaDescription(remainder, maxLength);
      }
    }
    return buildStableAiNewsReference(normalized, maxLength);
  }

  const candidate = normalized.slice(0, end).trimEnd();
  const naturalBreak = Math.max(
    ...["：", "、", "，", "；", "。", "！", "？", ":", ",", ";", "!", "?"].map(
      (separator) => candidate.lastIndexOf(separator),
    ),
  );
  const preferred =
    naturalBreak >= Math.floor(end * 0.6)
      ? candidate.slice(0, naturalBreak).trimEnd()
      : candidate;

  return trimDanglingEnglishStopwords(
    preferred.replace(/[、，；：,:;\-–—|｜/\s]+$/g, "").trim(),
  );
}

function stripGenericEnglishNewsTitlePrefix(value: string) {
  return value
    .replace(/^how\s+enhe\s+ai\s+helps\s+users\s+understand\s+/i, "")
    .replace(/^enhe\s+ai\s+helps\s+users\s+understand\s+/i, "")
    .trim();
}

function stripGenericChineseNewsTitlePrefix(value: string) {
  return value
    .replace(/^全球\s*AI\s*资讯解读[：:]\s*/i, "")
    .replace(/^恩禾\s*ENHE\s*AI\s*如何帮助(?:中文)?用户理解\s*/i, "")
    .trim();
}

function cleanAiNewsSerpTitle(value: string) {
  return normalizeAiNewsMetaCandidate(value)
    .replace(/\s*(?:[|｜\-–—:：]\s*)?(?:影响解读|Impact Analysis)\s*$/i, "")
    .replace(/(?:\s*[|｜]\s*){2,}/g, " | ")
    .replace(/\s+/g, " ")
    .replace(/\s+([、，；。！？,:;!?])/g, "$1")
    .replace(/[\s、，；。！？,:;!?\-–—|｜/]+$/g, "")
    .replace(/(?:\s*[|｜:：、，；。！？,;!?\-–—/])+\s*$/u, "")
    .trim();
}

function isSingleOversizedAsciiToken(value: string, maxLength: number) {
  return (
    value.length > maxLength &&
    value.length > 0 &&
    Array.from(value).every((character) => isAsciiTokenCharacter(character))
  );
}

function buildReadableAsciiTokenTitle(value: string, maxLength: number) {
  const words = value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .replace(/(\d)([A-Za-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (words.length < 2) return "";

  let title = "";
  for (const word of words) {
    const candidate = title ? `${title} ${word}` : word;
    if (candidate.length > maxLength) {
      if (!title) continue;
      break;
    }
    title = candidate;
  }
  return title;
}

function buildStableAiNewsFingerprint(value: string) {
  let hash = 2_166_136_261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36).padStart(6, "0").slice(-6);
}

function buildStableAiNewsReference(value: string, maxLength: number) {
  const fingerprint = buildStableAiNewsFingerprint(value);
  for (const label of ["Reference", "Ref"]) {
    const reference = `${label} ${fingerprint}`;
    if (reference.length <= maxLength) return reference;
  }
  return fingerprint.slice(0, maxLength);
}

function buildOversizedAsciiTokenTitle({
  value,
  categoryName,
  maxLength,
}: {
  value: string;
  categoryName: string;
  maxLength: number;
}) {
  const readableTitle = buildReadableAsciiTokenTitle(value, maxLength);
  if (readableTitle) return readableTitle;

  const fingerprint = buildStableAiNewsFingerprint(value);
  for (const label of [categoryName, "AI"]) {
    const candidate = `${label} ${fingerprint}`.trim();
    if (candidate.length <= maxLength) return candidate;
  }
  return maxLength >= fingerprint.length ? fingerprint : "";
}

function truncateAiNewsSerpTitle(
  value: string,
  maxLength: number,
) {
  const cleaned = cleanAiNewsSerpTitle(value);
  if (maxLength <= 0) return "";
  if (cleaned.length <= maxLength) return trimDanglingTitleWords(cleaned);

  const end = findAsciiTokenSafeEnd(cleaned, maxLength);

  const candidate = cleaned.slice(0, end).trimEnd();
  const naturalBreak = Math.max(
    ...["：", "、", "，", "；", "。", "！", "？", ":", ",", ";", "!", "?"].map(
      (separator) => candidate.lastIndexOf(separator),
    ),
  );
  if (naturalBreak >= Math.floor(maxLength * 0.45)) {
    return trimDanglingTitleWords(
      cleanAiNewsSerpTitle(candidate.slice(0, naturalBreak)),
    );
  }

  const truncated = cleanAiNewsSerpTitle(candidate);
  return trimDanglingTitleWords(truncated);
}

export function buildAiNewsSerpTitle({
  title,
  categoryName,
  locale,
  maxLength,
  preserveCompletePhrase = false,
}: {
  title: string;
  categoryName?: string | null;
  locale: "zh" | "en";
  maxLength: number;
  preserveCompletePhrase?: boolean;
}) {
  if (maxLength <= 0) return "";
  if (maxLength === 1) return "";
  if (maxLength <= 5) return "AI";

  const normalizedTitle = normalizeAiNewsMetaCandidate(title);
  const normalizedCategory = cleanAiNewsSerpTitle(categoryName ?? "");
  const strippedTitle =
    locale === "en"
      ? stripGenericEnglishNewsTitlePrefix(normalizedTitle)
      : stripGenericChineseNewsTitlePrefix(normalizedTitle);
  const localizedTitle = strippedTitle || normalizedTitle;
  const source = cleanAiNewsSerpTitle(localizedTitle) || normalizedCategory || "AI";
  if (preserveCompletePhrase) {
    // Search snippets have no fixed character limit. Prefer a complete leading
    // clause, but never split Chinese words or an English product name to fit.
    if (source.length <= maxLength) return source;
    if (locale === "en" && /^How to [^:]+: .+/i.test(source)) return source;
    const question = locale === "zh" && source.match(/^[^：:｜|，！？]+，[^：:｜|，！？]+？/u);
    if (question) return question[0];
    const firstClause = source.split(/[：:｜|，,；;。!?！？]/u, 1)[0]?.trim();
    return firstClause && firstClause.length >= 8 ? firstClause : source;
  }
  const compactTitle = truncateAiNewsSerpTitle(source, maxLength);
  if (compactTitle) return compactTitle;

  if (isSingleOversizedAsciiToken(source, maxLength)) {
    return buildOversizedAsciiTokenTitle({
      value: source,
      categoryName: normalizedCategory,
      maxLength,
    });
  }

  return (
    truncateAiNewsSerpTitle(normalizedCategory, maxLength) ||
    (maxLength >= "AI".length ? "AI" : "")
  );
}

export function buildAiNewsAuthorSchema(
  author: string | null | undefined,
  organizationReference: { "@id": string },
) {
  const name = String(author ?? "").replace(/\s+/g, " ").trim();
  const normalizedName = name.toLowerCase().replace(/\s+/g, "");

  if (!name || normalizedName === "enheai" || normalizedName === "恩禾enheai") {
    return organizationReference;
  }

  return {
    "@type": "Person",
    name,
  };
}

export function parseNewsRelationIds(value: string | null | undefined) {
  const seen = new Set<string>();
  return String(value ?? "")
    .split(/[\n,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => {
      if (seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

const genericRelatedKeywordSet = new Set([
  "ai",
  "ai资讯",
  "ai快讯",
  "自动发布",
  "ai前沿",
  "enhe",
  "恩禾",
  "恩禾enhe ai",
]);

export function buildAiNewsRelatedKeywords({
  keywords,
  seoKeywords,
  categoryName,
  tagNames,
}: {
  title?: string | null;
  keywords?: string | null;
  seoKeywords?: string | null;
  categoryName?: string | null;
  tagNames?: string[];
}) {
  const seen = new Set<string>();
  return [
    ...(tagNames ?? []),
    keywords ?? "",
    seoKeywords ?? "",
    categoryName ?? "",
  ]
    .flatMap((value) => String(value).split(/[,\n，、|]/))
    .map((item) => item.trim())
    .filter((item) => item.length >= 3)
    .filter((item) => {
      const key = item.toLowerCase().replace(/\s+/g, "");
      if (genericRelatedKeywordSet.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8);
}

export function mergeAiNewsRelatedItems<T extends { id: string }>(
  groups: T[][],
  limit: number,
) {
  const seen = new Set<string>();
  const merged: T[] = [];

  for (const group of groups) {
    for (const item of group) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }

  return merged;
}

export function resolveNewsVideo(
  article: {
    videoUrl?: string | null;
    videoTitle?: string | null;
    videoDescription?: string | null;
  },
  fallbackTitle: string,
) {
  const url = String(article.videoUrl ?? "").trim();
  if (!isHttpNewsMediaUrl(url)) return null;

  const title = String(article.videoTitle ?? "").trim() || fallbackTitle;
  const description = String(article.videoDescription ?? "").trim();
  return {
    url,
    title,
    ...(description ? { description } : {}),
  };
}

export function toNewsIsoDate(value: Date | string) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}
