import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentLocale } from "@/lib/i18n";
import { requireAdmin } from "@/lib/auth";
import { ToolEditor } from "../../tool-admin-list";

export default async function AdminComfyUiWorkflowEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id }, notice, locale] = await Promise.all([params, searchParams, getCurrentLocale()]);
  const admin = await requireAdmin(locale);
  const [tool, categories, creator] = await Promise.all([
    id === "new"
      ? Promise.resolve(null)
      : prisma.tool.findFirst({
          where: { id, type: "comfyui_workflow" },
          include: {
            category: true,
            downloadFile: true,
            creator: { select: { id: true, nickname: true, avatar: true, creatorBio: true } },
            priceSpecs: {
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
              include: { _count: { select: { orders: true, purchases: true } } },
            },
            _count: { select: { orders: true, purchases: true } },
          },
        }),
    prisma.toolCategory.findMany({
      where: { type: "comfyui_workflow" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.user.findUnique({ where: { id: admin.id }, select: { id: true, nickname: true, creatorBio: true } }),
  ]);

  if (id !== "new" && !tool) notFound();

  return (
    <ToolEditor
      title={id === "new"
        ? (locale === "en" ? "New ComfyUI workflow" : "新增 ComfyUI 工作流")
        : (locale === "en" ? "Edit ComfyUI workflow" : "编辑 ComfyUI 工作流")}
      type="comfyui_workflow"
      locale={locale}
      tool={tool ?? undefined}
      categories={categories}
      notice={notice}
      currentUser={{ id: admin.id, nickname: creator?.nickname ?? admin.nickname ?? null, creatorBio: creator?.creatorBio ?? null }}
    />
  );
}
