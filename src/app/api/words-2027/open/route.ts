import { prisma } from "@/lib/db";
import { featuredTrack } from "@/lib/words-2027/letter";
import { canExport, orderSelect, privateHeaders, wordsError } from "@/lib/words-2027/orders";
import { readBody, readShared } from "@/lib/words-2027/share";
import { streamLetter } from "./letter-stream";

export const runtime = "nodejs";

// Pass the fragment in a POST body so web server logs and referrers never include the access code.
export async function POST(request: Request) {
  const data = await readBody(request, 200);
  const missing = () => wordsError("链接不完整或作品已不可用。", 404);
  if (!data || typeof data !== "object" || !("token" in data) || typeof data.token !== "string") return missing();
  const record = await readShared(data.token);
  if (!record) return missing();
  const usage = await prisma.toolUsageLog.findUnique({ where: { id: record.usageId }, select: { userId: true } });
  if (!usage) return missing();
  if (record.orderId) {
    const order = await prisma.order.findFirst({ where: { id: record.orderId, userId: usage.userId }, select: orderSelect });
    if (!order || !canExport(order, usage.userId)) return missing();
  }
  // Only signal the public default track after access checks, before the photo payload arrives.
  const headers = new Headers(privateHeaders);
  if (record.letter.song?.src === featuredTrack.src) headers.set("X-Words-Music", "featured");
  if (request.headers.get("Accept") === "application/x-ndjson") return streamLetter(record.letter, headers);
  return Response.json(record.letter, { headers });
}
