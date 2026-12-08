import type { RedesignLocale } from "@/components/redesign/types";
import { buildCanonicalToolPath } from "@/lib/public-slugs";
import { resolvePublicToolImageSrc } from "@/lib/tool-image";
import {
  buildLocalizedToolPreviewText,
  resolveLocalizedToolIdentity,
  shouldIndexEnglishToolPage,
} from "@/lib/tool-localization";
import { getPrimaryToolPrice } from "@/lib/tool-price-specs";
import { buildToolCardHighlights } from "@/lib/tool-card-highlights";

import {
  AI_MODEL_CATEGORY_LABELS,
  AI_WORKFLOW_CATEGORY_LABELS,
  AI_WORKFLOW_CATEGORIES,
  AI_MODEL_CATEGORIES,
  SOFTWARE_CATEGORIES,
  type SoftwareCategoryId,
  type SoftwareLeafCategoryId,
} from "./software-categories";

export const SOFTWARE_CATALOG_PAGE_SIZE = 12 as const;

export type PublicSoftwareCatalogRow = {
  id: string;
  slug: string;
  name: string;
  englishName: string | null;
  type: "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";
  shortDescription: string;
  content: string;
  valueProposition?: string | null;
  englishValueProposition?: string | null;
  coverImage: string | null;
  isDownloadPaid: boolean;
  isMemberOnly?: boolean;
  downloadPrice: unknown;
  isHomeRecommended: boolean;
  securityReviewedAt?: Date | string | null;
  downloadCount?: number;
  usageCount?: number;
  sortOrder: number;
  createdAt: Date | string;
  updatedAt?: Date | string;
  category: { name: string } | null;
  supportedAgents?: string[];
  priceSpecs: Array<{
    price: unknown;
    status: "active" | "disabled";
    sortOrder: number;
  }>;
};

export type SoftwareCatalogItem = {
  id: string;
  type: PublicSoftwareCatalogRow["type"];
  secondaryName: string | null;
  isPaid: boolean;
  isMemberOnly?: boolean;
  securityReviewedAt?: Date | string | null;
  supportedAgents?: string[];
  highlights: string[];
  downloadCount: number;
  usageCount: number;
  categoryId: SoftwareLeafCategoryId;
  name: string;
  description: string;
  valueProposition?: string;
  price: string;
  detailHref: string;
  media: {
    src: string;
    alt: string;
    width: number;
    height: number;
  } | null;
};

export type SoftwareCatalogPage = {
  items: SoftwareCatalogItem[];
  newReleases: SoftwareCatalogItem[];
  featuredProducts: SoftwareCatalogItem[];
  total: number;
  page: number;
  pageSize: typeof SOFTWARE_CATALOG_PAGE_SIZE;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
  previousHref: string | null;
  nextHref: string | null;
};

export type SoftwareCatalogSearchParams = Record<
  string,
  string | string[] | undefined
>;

const leafCategoryIds = new Set<SoftwareCategoryId>(
  [...SOFTWARE_CATEGORIES, ...AI_MODEL_CATEGORIES, ...AI_WORKFLOW_CATEGORIES].map((category) => category.id),
);

export function parseSoftwareCatalogSearchParams(
  searchParams: SoftwareCatalogSearchParams,
): { page: number; category: SoftwareLeafCategoryId | undefined; q?: string } | null {
  const rawPage = searchParams.page;
  const rawCategory = searchParams.category;
  const rawQuery = searchParams.q;

  if (Array.isArray(rawPage) || Array.isArray(rawCategory) || Array.isArray(rawQuery)) return null;
  const q = rawQuery?.trim();
  if (q && q.length > 200) return null;

  const normalizedPage = rawPage?.trim();
  const page = normalizedPage ? Number(normalizedPage) : 1;
  if (
    (normalizedPage && !/^[1-9]\d*$/.test(normalizedPage)) ||
    !Number.isSafeInteger(page) ||
    page < 1
  ) {
    return null;
  }

  const normalizedCategory = rawCategory?.trim() as
    | SoftwareCategoryId
    | undefined;
  if (
    normalizedCategory &&
    !leafCategoryIds.has(normalizedCategory)
  ) {
    return null;
  }

  return {
    page,
    category:
      normalizedCategory && normalizedCategory !== "all"
        ? normalizedCategory
        : undefined,
    ...(q ? { q } : {}),
  };
}

export function buildSoftwareCatalogPage({
  rows,
  locale,
  category,
  page,
  q,
  catalogType = "software",
}: {
  rows: PublicSoftwareCatalogRow[];
  locale: RedesignLocale;
  category?: SoftwareLeafCategoryId;
  page: number;
  q?: string;
  catalogType?: "software" | "ai_model" | "comfyui_workflow";
}): SoftwareCatalogPage | null {
  if (!Number.isSafeInteger(page) || page < 1) return null;

  const normalizedQuery = q?.trim().toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN");
  const publicRows = rows
    .filter((row) => row.type === catalogType)
    .filter((row) => isVisibleInLocale(row, locale))
    .map((row) => ({ row, categoryId: resolveSoftwareCatalogCategory(row) }))
    .filter((entry) => !category || entry.categoryId === category)
    .filter(({ row, categoryId }) => !normalizedQuery || [
      row.name,
      row.englishName,
      buildLocalizedToolPreviewText({ ...row, categoryName: row.category?.name }, locale),
      row.category?.name,
      ...buildToolCardHighlights(row, locale),
      (catalogType === "ai_model"
        ? AI_MODEL_CATEGORY_LABELS[categoryId]
        : catalogType === "comfyui_workflow"
          ? AI_WORKFLOW_CATEGORY_LABELS[categoryId]
        : SOFTWARE_CATEGORIES.find((category) => category.id === categoryId)?.label)?.[locale],
    ].filter(Boolean).some((value) => value!.toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN").includes(normalizedQuery)))
    .sort(compareCatalogRows);
  const total = publicRows.length;
  const totalPages = Math.ceil(total / SOFTWARE_CATALOG_PAGE_SIZE);

  if (page > Math.max(1, totalPages)) return null;

  const pageStart = (page - 1) * SOFTWARE_CATALOG_PAGE_SIZE;
  const items = publicRows
    .slice(pageStart, pageStart + SOFTWARE_CATALOG_PAGE_SIZE)
    .map(({ row, categoryId }) => buildCatalogItem(row, categoryId, locale));
  const newReleases = [...publicRows]
    .sort(compareNewReleaseRows)
    .slice(0, 4)
    .map(({ row, categoryId }) => buildCatalogItem(row, categoryId, locale));
  const featuredProducts = publicRows
    .filter(({ row }) => row.isHomeRecommended)
    .slice(0, 3)
    .map(({ row, categoryId }) => buildCatalogItem(row, categoryId, locale));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return {
    items,
    newReleases,
    featuredProducts,
    total,
    page,
    pageSize: SOFTWARE_CATALOG_PAGE_SIZE,
    totalPages,
    hasPrevious,
    hasNext,
    previousHref: hasPrevious
      ? buildCatalogHref(locale, category, page - 1, q, catalogType)
      : null,
    nextHref: hasNext ? buildCatalogHref(locale, category, page + 1, q, catalogType) : null,
  };
}

export async function getProductionSoftwareCatalog({
  locale,
  category,
  page,
  q,
  catalogType = "software",
}: {
  locale: RedesignLocale;
  category?: SoftwareLeafCategoryId;
  page: number;
  q?: string;
  catalogType?: "software" | "ai_model" | "comfyui_workflow";
}) {
  const publicContent = await import("@/lib/public-content");
  const rows = catalogType === "ai_model"
    ? await publicContent.getPublicAiModelCatalogRows()
    : catalogType === "comfyui_workflow"
      ? await publicContent.getPublicComfyUiWorkflowCatalogRows()
      : await publicContent.getPublicSoftwareCatalogRows();

  return buildSoftwareCatalogPage({ rows, locale, category, page, q, catalogType });
}

export async function getProductionSoftwareRouteData({
  locale,
  searchParams,
  catalogType = "software",
}: {
  locale: RedesignLocale;
  searchParams: SoftwareCatalogSearchParams;
  catalogType?: "software" | "ai_model" | "comfyui_workflow";
}) {
  const request = parseSoftwareCatalogSearchParams(searchParams);
  if (!request) return null;

  let rows: PublicSoftwareCatalogRow[] = [];
  if (process.env.DATABASE_URL?.trim()) {
    const publicContent = await import("@/lib/public-content");
    rows = catalogType === "ai_model"
      ? await publicContent.getPublicAiModelCatalogRows()
      : catalogType === "comfyui_workflow"
        ? await publicContent.getPublicComfyUiWorkflowCatalogRows()
        : await publicContent.getPublicSoftwareCatalogRows();
  }
  const listing = buildSoftwareCatalogPage({ rows, locale, ...request, catalogType });
  if (!listing) return null;

  return {
    listing,
    languageHrefs: buildSoftwareCatalogLanguageHrefs(
      rows,
      request.category,
      request.page,
      request.q,
      catalogType,
    ),
  };
}

export function buildSoftwareCatalogLanguageHrefs(
  rows: PublicSoftwareCatalogRow[],
  category: SoftwareLeafCategoryId | undefined,
  page: number,
  q?: string,
  catalogType: "software" | "ai_model" | "comfyui_workflow" = "software",
) {
  return Object.fromEntries(
    (["zh", "en"] as const).map((locale) => {
      const targetPage = buildSoftwareCatalogPage({
        rows,
        locale,
        category,
        page,
        q,
        catalogType,
      });

      return [
        locale,
        buildCatalogHref(locale, category, targetPage ? page : 1, q, catalogType),
      ];
    }),
  ) as Record<RedesignLocale, string>;
}

function isVisibleInLocale(
  row: PublicSoftwareCatalogRow,
  locale: RedesignLocale,
) {
  // The model catalog includes published models even when the English detail is not indexable.
  if (locale === "en" && row.type !== "ai_model") return shouldIndexEnglishToolPage(row);

  return Boolean(
    row.name.trim() &&
      buildLocalizedToolPreviewText(
        { ...row, categoryName: row.category?.name },
        "zh",
      ).trim(),
  );
}

function resolveSoftwareCatalogCategory(
  row: PublicSoftwareCatalogRow,
): SoftwareLeafCategoryId {
  if (row.type === "ai_model") return resolveAiModelCatalogCategory(row);
  if (row.type === "comfyui_workflow") return resolveAiWorkflowCatalogCategory(row);
  if (row.type === "ai_skill" || row.type === "ai_workflow" || row.type === "skill_learning") {
    return "skill";
  }

  const identity = normalizeCategoryText(
    `${row.name} ${row.englishName ?? ""} ${row.slug}`,
  );
  const category = normalizeCategoryText(row.category?.name ?? "");
  if (category === "数字人口播") return "presenter";
  if (category === "视频生成" || category === "ai视频生成") return "video";
  if (category === "语音生成" || category === "ai语音生成") return "audio";
  const combined = `${identity} ${category}`;

  if (matchesCategory(combined, ["语音", "音频", "voice", "audio"])) {
    return "audio";
  }
  if (matchesCategory(combined, ["智能体", "agent"])) return "agent";
  if (
    matchesCategory(identity, [
      "图片",
      "图像",
      "image",
      "photo",
      "portrait",
      "face",
    ])
  ) {
    return "image";
  }
  if (matchesCategory(identity, ["视频", "video"])) return "video";
  if (matchesCategory(category, ["图片", "图像", "image", "photo"])) {
    return "image";
  }
  if (matchesCategory(category, ["视频", "video"])) return "video";

  return "efficiency";
}

function resolveAiModelCatalogCategory(row: PublicSoftwareCatalogRow): SoftwareLeafCategoryId {
  const identity = normalizeCategoryText(`${row.name} ${row.englishName ?? ""} ${row.slug}`);
  const category = normalizeCategoryText(row.category?.name ?? "");
  const combined = `${identity} ${category}`;
  if (matchesCategory(combined, ["安全评测", "safety evaluation", "refusal evaluation", "prompt injection defense"])) return "safety-evaluation";
  if (matchesCategory(combined, ["官方", "official", "base model"])) return "official";
  if (matchesCategory(combined, ["对话", "chat", "instruct", "语言模型", "language model"])) return "chat";
  if (matchesCategory(combined, ["文生图", "text to image", "text2image"])) return "text-to-image";
  if (matchesCategory(combined, ["图生图", "image to image", "image2image"])) return "image-to-image";
  if (matchesCategory(combined, ["多图参考", "multi reference", "multi-reference"])) return "multi-reference-image";
  if (matchesCategory(combined, ["文生视频", "text to video", "text2video"])) return "text-to-video";
  if (matchesCategory(combined, ["图生视频", "image to video", "image2video"])) return "image-to-video";
  if (matchesCategory(combined, ["多模态", "multimodal", "vision language"])) return "presenter";
  if (matchesCategory(combined, ["视频", "video"])) return "video";
  if (matchesCategory(combined, ["图像", "图片", "image", "vision"])) return "image";
  if (matchesCategory(combined, ["语音", "音频", "audio", "speech", "voice"])) return "audio";
  if (matchesCategory(combined, ["轻量", "小模型", "compact", "small model", "lightweight"])) return "efficiency";
  if (matchesCategory(combined, ["部署", "deployment", "inference server", "运行框架"])) return "skill";
  return "agent";
}

function resolveAiWorkflowCatalogCategory(row: PublicSoftwareCatalogRow): SoftwareLeafCategoryId {
  const text = normalizeCategoryText(`${row.category?.name ?? ""} ${row.name} ${row.englishName ?? ""} ${row.slug}`);
  if (matchesCategory(text, ["多图参考", "多参考", "multi reference", "multi-reference", "ipadapter", "pulid"])) return "multi-reference-image";
  if (matchesCategory(text, ["图生视频", "image to video", "image2video", "i2v"])) return "image-to-video";
  if (matchesCategory(text, ["文生视频", "text to video", "text2video", "t2v"])) return "text-to-video";
  if (matchesCategory(text, ["图生图", "image to image", "image2image", "i2i", "inpaint", "outpaint"])) return "image-to-image";
  if (matchesCategory(text, ["文生图", "text to image", "text2image", "txt2img", "t2i"])) return "text-to-image";
  if (matchesCategory(text, ["对话", "chat", "llm", "language model"])) return "chat";
  if (matchesCategory(text, ["音频", "语音", "audio", "speech", "voice"])) return "audio-generation";
  if (matchesCategory(text, ["放大", "修复", "upscale", "restore", "controlnet", "lora"])) return "upscale-control";
  if (matchesCategory(text, ["多功能", "multifunction", "all in one"])) return "multifunction";
  return "other";
}

function normalizeCategoryText(value: string) {
  return value.toLowerCase().replace(/[\/\\|&+_\-]/g, " ");
}

function matchesCategory(value: string, terms: string[]) {
  return terms.some((term) => value.includes(term));
}

function compareCatalogRows(
  left: { row: PublicSoftwareCatalogRow },
  right: { row: PublicSoftwareCatalogRow },
) {
  return (
    left.row.sortOrder - right.row.sortOrder ||
    getCreatedAtTime(right.row.createdAt) - getCreatedAtTime(left.row.createdAt) ||
    left.row.id.localeCompare(right.row.id)
  );
}

function compareNewReleaseRows(
  left: { row: PublicSoftwareCatalogRow },
  right: { row: PublicSoftwareCatalogRow },
) {
  return (
    getCreatedAtTime(right.row.createdAt) - getCreatedAtTime(left.row.createdAt) ||
    left.row.sortOrder - right.row.sortOrder ||
    left.row.id.localeCompare(right.row.id)
  );
}

function getCreatedAtTime(value: Date | string) {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

export function buildPublicSoftwareCatalogItem(
  row: PublicSoftwareCatalogRow,
  locale: RedesignLocale,
): SoftwareCatalogItem {
  return buildCatalogItem(row, resolveSoftwareCatalogCategory(row), locale);
}
function buildCatalogItem(
  row: PublicSoftwareCatalogRow,
  categoryId: SoftwareLeafCategoryId,
  locale: RedesignLocale,
): SoftwareCatalogItem {
  const localizedIdentity = resolveLocalizedToolIdentity(row, locale);
  const description = buildLocalizedToolPreviewText(
    { ...row, categoryName: row.category?.name },
    locale,
  );
  const localizedValueProposition = locale === "en"
    ? row.englishValueProposition?.trim()
    : row.valueProposition?.trim();
  const primaryPrice = getPrimaryToolPrice(
    row.priceSpecs,
    row.type === "software" || row.type === "ai_skill" || row.type === "ai_workflow" || row.type === "ai_model" || row.type === "comfyui_workflow"
      ? row.downloadPrice
      : 0,
  );
  const isPaid =
    !row.isMemberOnly && primaryPrice > 0 &&
    (row.type === "software" || row.type === "ai_skill" || row.type === "ai_workflow" || row.type === "ai_model" || row.type === "comfyui_workflow"
      ? row.isDownloadPaid
      : true);
  const mediaSrc = resolvePublicToolImageSrc(row.id, row.coverImage, row.updatedAt);

  return {
    id: row.id,
    type: row.type,
    securityReviewedAt: row.securityReviewedAt ?? null,
    supportedAgents: row.supportedAgents ?? [],
    secondaryName: locale === "zh" ? localizedIdentity.secondaryName : null,
    isPaid,
    isMemberOnly: row.isMemberOnly || undefined,
    highlights: buildToolCardHighlights({ ...row, isDownloadPaid: isPaid }, locale),
    downloadCount: row.downloadCount ?? 0,
    usageCount: row.usageCount ?? 0,
    categoryId,
    name: localizedIdentity.primaryName,
    description,
    valueProposition: localizedValueProposition || undefined,
    price: row.isMemberOnly ? (locale === "en" ? "Members only" : "会员专享") : isPaid
      ? `¥${primaryPrice.toFixed(2)}`
      : locale === "en"
        ? "Free"
        : "免费",
    detailHref: buildCanonicalToolPath(row, locale),
    media: mediaSrc
      ? {
          src: mediaSrc,
          alt: localizedIdentity.primaryName,
          width: 1672,
          height: 941,
        }
      : null,
  };
}

function buildCatalogHref(
  locale: RedesignLocale,
  category: SoftwareLeafCategoryId | undefined,
  page: number,
  q?: string,
  catalogType: "software" | "ai_model" | "comfyui_workflow" = "software",
) {
  const basePath = catalogType === "ai_model"
    ? locale === "en" ? "/en/ai-models" : "/ai-models"
    : catalogType === "comfyui_workflow"
      ? locale === "en" ? "/en/comfyui-workflows" : "/comfyui-workflows"
      : locale === "en" ? "/en/software" : "/software";
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  if (q?.trim()) params.set("q", q.trim());
  const query = params.toString();

  return query ? `${basePath}?${query}` : basePath;
}
