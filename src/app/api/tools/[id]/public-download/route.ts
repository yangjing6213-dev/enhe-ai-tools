import { createHash } from "node:crypto";
import { revalidateTag } from "next/cache";
import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getDownloadRateLimitConfig } from "@/lib/access-rules";
import { getCurrentUser } from "@/lib/auth";
import { getPublicDownloadLinks } from "@/lib/tool-download-link";
import { getPrimaryToolPrice } from "@/lib/tool-price-specs";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { hasAutomatedUserAgent, productDeliveryMeasurementVersion } from "@/lib/product-delivery-metrics";

export const dynamic = "force-dynamic";

const responseHeaders = { "Cache-Control": "private, no-store", Pragma: "no-cache" };
const visitors = new Map<string, { start: number; count: number }>();

function consumeDownloadLimit(request: Request, toolId: string) {
  const { max, windowSeconds } = getDownloadRateLimitConfig();
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  for (const [key, bucket] of visitors) if (now - bucket.start >= windowMs) visitors.delete(key);
  const key = createHash("sha256").update(`${toolId}\0${request.headers.get("x-real-ip")?.trim() || "anonymous"}`).digest("hex");
  const bucket = visitors.get(key) ?? { start: now, count: 0 };
  if (bucket.count >= max || (!visitors.has(key) && visitors.size >= 10_000)) {
    return Math.max(1, Math.ceil((windowMs - (now - bucket.start)) / 1000));
  }
  bucket.count += 1;
  visitors.set(key, bucket);
  return 0;
}

export async function HEAD() {
  return new Response(null, { status: 405, headers: { ...responseHeaders, Allow: "GET" } });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (request.method !== "GET") return HEAD();
  if (["purpose", "sec-purpose"].some(name => /prefetch/i.test(request.headers.get(name) ?? ""))
    || request.headers.has("next-router-prefetch") || request.headers.has("x-middleware-prefetch")) {
    return new Response(null, { status: 204, headers: responseHeaders });
  }
  const query = new URL(request.url).searchParams;
  const rawIndex = query.get("index") ?? "0";
  const index = Number(rawIndex);
  if ([...query.keys()].some(name => name !== "index") || query.getAll("index").length > 1
    || !/^(?:0|[1-9]\d*)$/.test(rawIndex) || !Number.isSafeInteger(index)) {
    return NextResponse.json({ message: "下载入口无效。" }, { status: 400, headers: responseHeaders });
  }

  const { id } = await params;
  try {
    const tool = await prisma.tool.findUnique({
      where: { id },
      select: {
        id: true, type: true, status: true, deliveryMode: true, isDownloadPaid: true, isMemberOnly: true, downloadPrice: true,
        downloadFile: { select: { id: true, filePath: true, fileUrl: true } },
        priceSpecs: { where: { status: "active" }, select: { price: true, status: true } },
      },
    });
    if (!tool || tool.status !== "published" || tool.isMemberOnly || tool.type === "ai_workflow" || tool.deliveryMode === "how_to") {
      return NextResponse.json({ message: "公开下载入口不可用。" }, { status: 404, headers: responseHeaders });
    }
    const price = getPrimaryToolPrice(tool.priceSpecs, tool.downloadPrice);
    const paid = price > 0 && (tool.isDownloadPaid || tool.type === "online" || tool.type === "skill_learning");
    const links = getPublicDownloadLinks(tool.downloadFile, paid);
    const target = links[index];
    if (!tool.downloadFile || !target) {
      return NextResponse.json({ message: "公开下载入口不可用。" }, { status: 404, headers: responseHeaders });
    }
    const retryAfter = consumeDownloadLimit(request, tool.id);
    if (retryAfter) {
      return NextResponse.json({ message: "下载过于频繁，请稍后再试。" }, {
        status: 429, headers: { ...responseHeaders, "Retry-After": String(retryAfter) },
      });
    }
    // Count a prepared download entry, without fetching or claiming completion of the external transfer.
    const response = new Response(null, {
      status: 302, headers: { ...responseHeaders, Location: new URL(target).href },
    });
    const fileId = tool.downloadFile.id;
    await prisma.$transaction(async tx => {
      await tx.tool.update({ where: { id: tool.id }, data: { downloadCount: { increment: 1 } } });
      await tx.file.update({ where: { id: fileId }, data: { downloadCount: { increment: 1 } } });
    });
    try {
      revalidateTag("public-tools");
    } catch {
      // A cache failure after committing must not turn a valid download into a retry and another count.
      console.error("Public download catalog cache invalidation failed.");
    }
    try {
      const automated = hasAutomatedUserAgent(request.headers.get("user-agent"));
      after(async () => {
        const user = await getCurrentUser().catch(() => null);
        for (const eventName of ["product_download_requested", "product_download_access_granted", "product_download_response_prepared"] as const) {
          try {
            await trackAnalyticsEvent({
              userId: user?.id ?? null,
              eventName, entityType: "tool", entityId: tool.id, path: "/api/tools/[id]/public-download",
              metadata: { responseKind: "public_redirect", measurementVersion: productDeliveryMeasurementVersion, automated },
              networkContext: { ip: null, userAgent: null },
            });
          } catch {
            // Analytics must not interrupt a valid download.
          }
        }
      });
    } catch {
      // Test and non-request contexts may not support after().
    }
    return response;
  } catch {
    return NextResponse.json({ message: "下载服务暂不可用，请稍后再试。" }, { status: 503, headers: responseHeaders });
  }
}
