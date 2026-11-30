import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getRichTextMedia } from "@/lib/rich-text-media";
import { getSecureCosMediaUrl, parseCosPublicUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

function parseProductMediaSource(source: string) {
  if (source.length > 4096 || /[\\\x00-\x20\x7f<>"']/u.test(source)) return null;
  const rawPath = /^https:\/\/[^/]+\/([^?#]*)/i.exec(source)?.[1];
  if (!rawPath || rawPath.split("/").some((part) => !part || part === "." || part === ".." || part.includes("%"))) return null;
  const url = new URL(source);
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const file = parseCosPublicUrl(source);
  if (!file || file.bucket !== process.env.TENCENT_COS_BUCKET?.trim()) return null;
  const image = /\.(?:avif|gif|jpe?g|png|webp)$/i.test(file.key);
  const video = /\.(?:mp4|webm|mov|m4v)$/i.test(file.key);
  if (!image && !video) return null;
  const publicNamespace = file.key.startsWith("files/")
    || (image && /^tool-(?:cover|product)-[^/]+\//i.test(file.key))
    || (video && file.key.startsWith("tool-videos/"));
  return publicNamespace ? { kind: image ? "image" : "video" } : null;
}

function unavailable() {
  return NextResponse.json({ message: "Product media source is not available." }, { status: 404 });
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const toolId = searchParams.get("toolId")?.trim();
  const source = searchParams.get("src")?.trim();
  const preview = searchParams.get("preview") === "1";
  if (!source || (!preview && !toolId) || (toolId && !/^[a-zA-Z0-9_-]{1,100}$/u.test(toolId))) {
    return NextResponse.json({ message: "Missing or invalid product media parameters." }, { status: 400 });
  }

  try {
    const file = parseProductMediaSource(source);
    if (!file) return unavailable();
    if (preview) {
      const actor = await getCurrentUser();
      if (!actor) return NextResponse.json({ message: "Authentication is required." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
      if (actor.role !== "admin") return NextResponse.json({ message: "Administrator access is required." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    } else {
      const tool = await prisma.tool.findFirst({ where: { id: toolId, status: "published" }, select: { content: true } });
      if (!tool || !getRichTextMedia(tool.content).some((media) => media.src === source && media.kind === file.kind)) return unavailable();
    }
    const signedUrl = await getSecureCosMediaUrl(source);
    if (!signedUrl) return unavailable();
    const response = NextResponse.redirect(signedUrl);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return unavailable();
  }
}
