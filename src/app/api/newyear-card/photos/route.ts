import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";
import { saveUploadedFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 跨年贺卡照片上传：登录用户、图片重编码为 WebP（去 EXIF、限尺寸），供分享链接的动效使用。
const attempts = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 45; // 3 张贺卡 × 15 张
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ code: "LOGIN_REQUIRED" }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return NextResponse.json({ code: "ORIGIN" }, { status: 403 });
  }
  const now = Date.now();
  const recent = (attempts.get(user.id) ?? []).filter((t) => t > now - WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return NextResponse.json({ code: "RATE_LIMIT" }, { status: 429 });
  attempts.set(user.id, [...recent, now]);

  const form = await request.formData().catch(() => null);
  const input = form?.get("file");
  if (!(input instanceof File) || !input.type.startsWith("image/")) {
    return NextResponse.json({ code: "INVALID_IMAGE" }, { status: 400 });
  }
  if (input.size > MAX_BYTES) return NextResponse.json({ code: "TOO_LARGE" }, { status: 413 });
  try {
    const buf = Buffer.from(await input.arrayBuffer());
    const webp = await sharp(buf).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
    const file = new File([new Uint8Array(webp)], "newyear-card-photo.webp", { type: "image/webp" });
    const stored = await saveUploadedFile(file, { folder: "newyear-card", access: "public", maxBytes: MAX_BYTES });
    return NextResponse.json({ url: stored.fileUrl }, { status: 201 });
  } catch {
    return NextResponse.json({ code: "UPLOAD_FAILED" }, { status: 500 });
  }
}
