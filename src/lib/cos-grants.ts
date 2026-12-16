import { createHash } from "node:crypto";
import { after } from "next/server";
import { prisma } from "@/lib/db";

type Asset = { filePath: string; fileSize?: number | bigint | null };

export function cosGrant(file: Asset, memberGrant: boolean) {
  if (!file.filePath?.startsWith("cos://")) return null;
  return {
    cosAsset: createHash("sha256").update(file.filePath).digest("hex"),
    memberGrant,
    ...(file.fileSize != null && file.fileSize > 0 ? { sizeBytes: Number(file.fileSize) } : {}),
  };
}

// Source archives and install instructions do not pass through the product download route.
// Keep their cost observations separate from the product conversion funnel.
export function recordWorkflowGrant(toolId: string, userId: string | null, channel: "archive" | "install", file: Asset, member: boolean) {
  try {
    const metadata = cosGrant(file, member);
    if (!metadata) return;
    after(async () => {
      try {
        await prisma.analyticsEvent.create({ data: {
          eventName: "workflow_cos_grant", entityType: "tool", entityId: toolId, userId,
          metadata: { ...metadata, channel },
        } });
      } catch {
        console.warn("Workflow delivery cost observation unavailable.");
      }
    });
  } catch {
    // Reporting must not block delivery.
  }
}
