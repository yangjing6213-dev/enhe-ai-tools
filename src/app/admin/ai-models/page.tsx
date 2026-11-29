import { buildAdminToolPageHref, buildAdminToolWhere, parseAdminToolListParams } from "@/lib/admin-list";
import { prisma } from "@/lib/db";
import { getCurrentLocale } from "@/lib/i18n";
import { ToolAdminList } from "../tool-admin-list";

export default async function AdminAiModelsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [params, locale] = await Promise.all([searchParams, getCurrentLocale()]);
  const filters = parseAdminToolListParams(params);
  const where = buildAdminToolWhere("ai_model", filters);
  const [tools, total, categories] = await Promise.all([
    prisma.tool.findMany({
      where,
      include: {
        category: true,
        downloadFile: true,
        tutorials: { where: { status: "active" } },
        priceSpecs: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      skip: filters.skip,
      take: filters.take,
    }),
    prisma.tool.count({ where }),
    prisma.toolCategory.findMany({
      where: { type: "ai_model" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <ToolAdminList
      title={locale === "en" ? "Local AI model management" : "本地部署 AI 模型管理"}
      type="ai_model"
      locale={locale}
      tools={tools}
      notice={params}
      categories={categories}
      filters={filters}
      total={total}
      pageCount={Math.max(1, Math.ceil(total / filters.pageSize))}
      buildPageHref={(page) => buildAdminToolPageHref("/admin/ai-models", filters, page)}
    />
  );
}
