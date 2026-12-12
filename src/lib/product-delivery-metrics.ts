import { prisma } from "@/lib/db";

export const productDeliveryEvents = [
  "product_download_requested",
  "product_download_access_granted",
  "product_download_response_prepared",
  "product_download_request_failed",
] as const;

export const productDeliveryMeasurementVersion = 2;

export function hasAutomatedUserAgent(userAgent: string | null | undefined) {
  return /bot|crawl|spider|httpclient|headless|python|curl|preview|scanner|wget/i.test(userAgent ?? "");
}

export async function getRecordedDeliveryResponses(toolIds: string[]) {
  if (!toolIds.length) return new Map<string, number>();
  try {
    const counts = await prisma.analyticsEvent.groupBy({
      by: ["entityId"],
      where: {
        eventName: "product_download_response_prepared",
        entityType: "tool",
        entityId: { in: toolIds },
        AND: [
          { metadata: { path: ["measurementVersion"], equals: productDeliveryMeasurementVersion } },
          { metadata: { path: ["automated"], equals: false } },
          { OR: [{ userId: null }, { user: { role: "user", isTestData: false } }] },
        ],
      },
      _count: { _all: true },
    });
    return new Map(counts.flatMap((row) => row.entityId ? [[row.entityId, row._count._all] as const] : []));
  } catch {
    // Counts are optional in the public catalog.
    return new Map<string, number>();
  }
}
