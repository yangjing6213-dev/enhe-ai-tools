import type { Prisma } from "@prisma/client";

export type FeaturedCatalog = "software" | "ai_model";
export const CATALOG_FEATURE_LIMIT = 3;
export const MODEL_FEATURE_MODE = "ai_model_catalog_feature_mode";

export function isFeaturedCatalog(type: string): type is FeaturedCatalog {
  return type === "software" || type === "ai_model";
}

// A manual empty selection must stay empty. Catalog defaults are never written
// on page views, and an existing selection always takes precedence.
export async function shouldShowDefaultModels(
  db: Pick<Prisma.TransactionClient, "siteSetting">,
  rows: ReadonlyArray<{ isHomeRecommended: boolean }>,
) {
  if (!rows.length || rows.some(row => row.isHomeRecommended)) return false;
  return !(await db.siteSetting.findUnique({ where: { key: MODEL_FEATURE_MODE }, select: { key: true } }));
}

export async function getCatalogFeatures(
  db: Pick<Prisma.TransactionClient, "siteSetting" | "tool">,
  type: FeaturedCatalog,
) {
  // This query deliberately ignores list pagination and search filters.
  const rows = await db.tool.findMany({
    where: { type, status: "published" },
    orderBy: [{ isHomeRecommended: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    take: CATALOG_FEATURE_LIMIT,
    select: { id: true, name: true, isHomeRecommended: true },
  });
  const automatic = type === "ai_model" && await shouldShowDefaultModels(db, rows);
  return {
    type,
    automatic,
    items: rows.filter(row => automatic || row.isHomeRecommended).map(({ id, name }) => ({ id, name })),
  };
}

export type CatalogSelection = Awaited<ReturnType<typeof getCatalogFeatures>>;
