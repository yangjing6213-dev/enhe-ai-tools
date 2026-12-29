"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";
import { createAdminAuditCreateData, getAdminAuditRequestContext } from "@/lib/admin-audit";
import { getAdminToolBasePath } from "@/lib/admin-tool-routes";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_FEATURE_LIMIT, getCatalogFeatures, isFeaturedCatalog, MODEL_FEATURE_MODE } from "@/lib/catalog-featured";
import { prisma } from "@/lib/db";

export async function setCatalogFeatured(type: string, id: string, featured: unknown) {
  const admin = await requireAdmin();
  if (!isFeaturedCatalog(type) || typeof id !== "string" || !id.trim() || id.length > 128 || typeof featured !== "boolean") {
    return "invalid" as const;
  }
  const context = await getAdminAuditRequestContext();
  const result = await prisma.$transaction(async tx => {
    // Serialize administrators competing for the same last slot.
    await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${"enhe:catalog-featured:" + type}, 0)) IS NULL AS locked`);
    const target = await tx.tool.findFirst({
      where: { type, status: "published", id }, select: { id: true },
    });
    if (!target) return "unavailable" as const;
    const selection = await getCatalogFeatures(tx, type);
    const before = selection.items.map(item => item.id);
    if (before.includes(id) === featured) return "ok" as const;
    if (featured && before.length >= CATALOG_FEATURE_LIMIT) return "full" as const;
    const after = featured ? [...before, id] : before.filter(value => value !== id);

    // Keep only the visible three from any overfull legacy selection. Update
    // changed rows only, so saving a list does not re-date unrelated products.
    await tx.tool.updateMany({
      where: { type, status: "published", isHomeRecommended: true, id: { notIn: after } },
      data: { isHomeRecommended: false },
    });
    if (after.length) {
      await tx.tool.updateMany({
        where: { type, status: "published", isHomeRecommended: false, id: { in: after } },
        data: { isHomeRecommended: true },
      });
    }
    if (type === "ai_model") {
      await tx.siteSetting.upsert({
        where: { key: MODEL_FEATURE_MODE },
        create: { key: MODEL_FEATURE_MODE, value: "manual" },
        update: { value: "manual" },
      });
    }
    const saved = await tx.tool.count({ where: { type, status: "published", isHomeRecommended: true, id: { in: after } } });
    if (saved !== after.length) throw new Error("Catalog selection changed during update");
    await tx.adminAuditLog.create({
      data: createAdminAuditCreateData({
        adminId: admin.id,
        action: "tool.catalog_featured",
        targetType: "tool",
        targetId: id,
        summary: featured ? "Featured a catalog product." : "Removed a catalog recommendation.",
        metadata: { type, featured, before, after, previousAutomatic: selection.automatic },
      }, context),
    });
    return "ok" as const;
  });

  const path = type === "software" ? "/software" : "/ai-models";
  revalidatePath(getAdminToolBasePath(type));
  if (result === "ok") {
    revalidateTag("public-tools");
    revalidatePath(path);
    revalidatePath("/en" + path);
  }
  return result;
}
