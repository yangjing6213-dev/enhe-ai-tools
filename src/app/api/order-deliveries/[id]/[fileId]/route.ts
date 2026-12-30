import { createReadStream } from "node:fs";
import { lstat } from "node:fs/promises";
import { Readable } from "node:stream";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseForumMediaRange } from "@/lib/forum-media";
import { deliveryMedia } from "@/lib/order-delivery";
import { getDeliveryForViewer } from "@/lib/order-delivery-service";
import { deliveryPath } from "@/lib/order-delivery-storage";

const privateHeaders = {
  "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex, nofollow"
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return new Response(null, { status: 401, headers: privateHeaders });
  const { id, fileId } = await params;
  const delivery = await getDeliveryForViewer(prisma, id, viewer);
  const attachment = delivery?.attachments.find(item => item.id === fileId);
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!attachment) return missing();

  const path = deliveryPath(attachment.id);
  const stat = await lstat(path).catch(() => null);
  if (!stat?.isFile() || stat.size !== attachment.fileSize) return missing();
  const range = parseForumMediaRange(request.headers.get("range"), stat.size);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { ...privateHeaders, "Content-Range": `bytes */${stat.size}` } });
  }
  const media = Object.values(deliveryMedia).includes(attachment.mimeType);
  const mode = media && new URL(request.url).searchParams.get("download") !== "1" ? "inline" : "attachment";
  const name = encodeURIComponent(attachment.fileName).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
  const headers = new Headers({
    ...privateHeaders, "Accept-Ranges": "bytes",
    "Content-Type": media ? attachment.mimeType : "application/octet-stream",
    "Content-Disposition": `${mode}; filename*=UTF-8''${name}`,
    "Content-Length": String(range ? range.end - range.start + 1 : stat.size)
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${stat.size}`);
  const stream = createReadStream(path, { ...range, signal: request.signal });
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { headers, status: range ? 206 : 200 });
}
