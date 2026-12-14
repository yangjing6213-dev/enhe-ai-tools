import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { userHasVip } from "@/lib/membership";
import { canReadForumAttachment, getForumImageMaxBytes, isForumAttachmentMembersOnly, isForumAttachmentPublic, isForumMediaSameOriginRequest, parseForumMediaRange } from "@/lib/forum-media";
import { deleteForumMediaStoredFile } from "@/lib/forum-media-storage";
import { getSecureCosMediaUrl, parseCosFilePath, resolvePrivateLocalUploadPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };
const deniedHeaders = { "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return unavailable();
  try {
    const item = await prisma.forumAttachment.findUnique({ where: { id }, include: { post: { select: { status: true, isMemberOnly: true } }, reply: { select: { status: true, post: { select: { status: true, isMemberOnly: true } } } } } });
    if (!item || item.discardedAt) return unavailable();
    const isPublic = isForumAttachmentPublic(item);
    const preview = new URL(request.url).searchParams.get("preview") === "1";
    if (preview) {
      const post = item.reply?.post ?? item.post;
      if (!post?.isMemberOnly || post.status !== "approved" || (item.reply && (item.post || item.reply.status !== "approved"))) return unavailable();
      if (item.kind !== "image" || item.mimeType !== "image/webp" || request.headers.has("range")) return unavailable();
    } else {
      const user = isPublic ? null : await getCurrentUser();
      const hasVip = Boolean(user && user.role !== "admin" && isForumAttachmentMembersOnly(item) && await userHasVip(user.id));
      if (!canReadForumAttachment(item, user, hasVip)) return unavailable();
    }
    if (!((item.kind === "image" && item.mimeType === "image/webp") || (item.kind === "video" && ["video/mp4", "video/webm"].includes(item.mimeType)))) return unavailable();
    const headers: Record<string, string> = { "Cache-Control": isPublic ? "public, max-age=0, must-revalidate" : "private, no-store", "Vary": "Cookie", "Content-Type": item.mimeType, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", "Content-Disposition": "inline" };
    const cos = parseCosFilePath(item.filePath);
    const local = cos ? null : resolvePrivateLocalUploadPath(item.filePath);
    if (cos && (!cos.key.startsWith("forum-media/") || cos.key.split("/").some((part) => part === "." || part === ".." || part.includes("\\")))) return unavailable();
    if (!cos && !local) return unavailable();
    if (preview && local && !local.startsWith(resolve(process.env.PRIVATE_UPLOAD_DIR ?? "private-uploads", "forum-media") + sep)) return unavailable();
    const size = local ? (await stat(local)).size : item.fileSize;
    if (preview) {
      if (!Number.isSafeInteger(size) || size <= 0 || size > getForumImageMaxBytes(item.reply ? "reply" : "post")) return unavailable();
      // Uploaded files are immutable. Check visibility again before reusing a browser's derivative.
      headers["Cache-Control"] = "private, max-age=0, must-revalidate";
      headers.ETag = `W/"forum-preview-v1-${id}"`;
      delete headers["Accept-Ranges"];
      if (request.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
    }
    const range = parseForumMediaRange(request.headers.get("range"), size);
    if (range === "invalid") return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    let body: ReadableStream<Uint8Array> | null;
    let status = range ? 206 : 200;
    if (local) {
      body = Readable.toWeb(createReadStream(local, range ?? undefined)) as ReadableStream<Uint8Array>;
    } else {
      const signed = await getSecureCosMediaUrl(item.filePath);
      if (!signed) return unavailable();
      const upstream = await fetch(signed, { headers: range ? { Range: `bytes=${range.start}-${range.end}` } : {}, redirect: "error", cache: "no-store", signal: request.signal });
      if (!upstream.ok || !upstream.body || ![200, 206].includes(upstream.status)) { await upstream.body?.cancel(); return unavailable(); }
      body = upstream.body;
      status = upstream.status;
    }
    if (preview) {
      if (status !== 200) { await body.cancel(); return unavailable(); }
      const image = await renderPreview(body, size);
      if (!image) return unavailable();
      return new Response(new Uint8Array(image), { headers });
    }
    if (range && status === 206) {
      headers["Content-Range"] = `bytes ${range.start}-${range.end}/${size}`;
      headers["Content-Length"] = String(range.end - range.start + 1);
    } else {
      headers["Content-Length"] = String(size);
    }
    return new Response(body, { status, headers });
  } catch {
    return unavailable();
  }
}

async function renderPreview(body: ReadableStream<Uint8Array>, size: number) {
  const reader = body.getReader();
  const bytes = Buffer.alloc(size);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > size) { await reader.cancel(); return null; }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== size) return null;
  const decoder = sharp(bytes, { limitInputPixels: 24_000_000, failOn: "warning" });
  const { format, width, height } = await decoder.metadata();
  if (format !== "webp" || !width || !height) return null;
  const edge = Math.min(800, Math.floor(Math.max(width, height) * 0.75));
  if (!edge) return null;
  return decoder.resize(edge, edge, { fit: "inside" }).webp({ quality: 70 }).toBuffer();
}

function unavailable() {
  return NextResponse.json({ code: "FORUM_MEDIA_NOT_AVAILABLE" }, { status: 404, headers: deniedHeaders });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ code: "FORUM_MEDIA_LOGIN" }, { status: 401, headers: deniedHeaders });
  if (!isForumMediaSameOriginRequest(request)) return NextResponse.json({ code: "FORUM_MEDIA_ORIGIN" }, { status: 403, headers: deniedHeaders });
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return unavailable();
  try {
    const item = await prisma.forumAttachment.findUnique({ where: { id } });
    if (!item || item.authorId !== user.id) return unavailable();
    if (item.postId || item.replyId) return NextResponse.json({ code: "FORUM_MEDIA_ALREADY_ATTACHED" }, { status: 409, headers: deniedHeaders });
    const where = { id, authorId: user.id, postId: null, replyId: null };
    const discardedAt = new Date();
    const marked = await prisma.forumAttachment.updateMany({ where, data: { discardedAt } });
    if (marked.count !== 1) return NextResponse.json({ code: "FORUM_MEDIA_ALREADY_ATTACHED" }, { status: 409, headers: deniedHeaders });
    if (!(await deleteForumMediaStoredFile(item.filePath))) return NextResponse.json({ code: "FORUM_MEDIA_UNAVAILABLE" }, { status: 503, headers: deniedHeaders });
    const removed = await prisma.forumAttachment.deleteMany({ where: { ...where, discardedAt } });
    if (removed.count !== 1) return NextResponse.json({ code: "FORUM_MEDIA_ALREADY_ATTACHED" }, { status: 409, headers: deniedHeaders });
    return NextResponse.json({ deleted: true }, { headers: deniedHeaders });
  } catch {
    return NextResponse.json({ code: "FORUM_MEDIA_UNAVAILABLE" }, { status: 500, headers: deniedHeaders });
  }
}
