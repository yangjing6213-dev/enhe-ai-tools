import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import {
  acceptsAudioHeader, featuredSong, maxLineEnLength, maxPhotoCaptionEnLength, maxPhotoCaptionLength,
  maxPhotoLength, maxSongNameLength, normalizeOptionalLines, singleLinePattern, type Letter,
} from "./letter";

export const orderKey = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const shareInput = z.object({
  letter: z.object({
    to: z.string().min(1).max(12), from: z.string().max(12),
    lines: z.array(z.string().min(1).max(36)).length(10),
    linesEn: z.array(z.string().max(maxLineEnLength).regex(singleLinePattern)).length(10).optional(),
    photos: z.array(z.string().max(maxPhotoLength)).length(15),
    photoCaptions: z.array(z.string().max(maxPhotoCaptionLength).regex(singleLinePattern)).length(15).optional(),
    photoCaptionsEn: z.array(z.string().max(maxPhotoCaptionEnLength).regex(singleLinePattern)).length(15).optional(),
    coverIndex: z.number().int().min(0).max(14).optional(),
    song: z.object({ name: z.string().min(1).max(maxSongNameLength), src: z.string().max(16 * 1024 * 1024 + 64) }).strict().nullable(),
  }).strict(),
  orderId: orderKey.optional(),
}).strict();

export async function readBody(request: Request, limit: number): Promise<unknown> {
  if (!request.body || request.headers.get("content-type")?.split(";")[0] !== "application/json"
    || Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return null; }
}

function decode(src: string) {
  const encoded = src.slice(src.indexOf(",") + 1);
  if (!encoded || /[^A-Za-z0-9+/=]/.test(encoded)) throw new Error("Invalid media");
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded) throw new Error("Invalid base64");
  return bytes;
}

const presets = new Map([
  ["65c0d99eccbcbf3c2ff2e949ee50d46a6872908266da44a3e9c78c33423bb4bf", featuredSong],
  ["c6ed7c77a1ee91b72d5b8807cbe3c8145c32a4461dec63689b33fe6624d8f0a3", "Auld Lang Syne"],
]);

function storedSong(song: Letter["song"]) {
  if (!song) return null;
  const data = decode(song.src);
  if (data.length > 12 * 1024 * 1024) throw new Error("Audio too large");
  // Only exact, known recordings can become shared site assets. Never follow an input URL.
  const preset = presets.get(createHash("sha256").update(data).digest("hex"));
  if (preset) return { name: preset, src: "/words-2027/music/" + encodeURIComponent(preset + ".mp3") };
  if (!acceptsAudioHeader(song.src.slice(5, song.src.indexOf(";")), data)) throw new Error("Invalid audio");
  // Local filenames can contain personal information.
  return { name: "自选音乐", src: song.src };
}

export async function storedLetter(letter: Letter): Promise<Letter> {
  const song = storedSong(letter.song);
  const photos = [];
  for (const src of letter.photos) {
    const image = sharp(decode(src), { limitInputPixels: 2048 * 2048, failOn: "error" });
    const metadata = await image.metadata();
    if (!["jpeg", "webp", "png"].includes(metadata.format ?? "") || (metadata.pages ?? 1) > 1) throw new Error("Invalid photo");
    const bytes = await image.rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    photos.push("data:image/webp;base64," + bytes.toString("base64"));
  }
  return {
    to: letter.to, from: letter.from, lines: letter.lines, photos, song, coverIndex: letter.coverIndex ?? 0,
    linesEn: normalizeOptionalLines(letter.linesEn),
    photoCaptions: normalizeOptionalLines(letter.photoCaptions),
    photoCaptionsEn: normalizeOptionalLines(letter.photoCaptionsEn),
  };
}

type Shared = { letter: Letter; usageId: string; orderId?: string };

function root() {
  return path.resolve(process.cwd(), process.env.PRIVATE_UPLOAD_DIR || "private-uploads", "words-2027");
}

// The receipt locates an owner's existing copy, the random suffix grants read access.
// Neither the original order number nor the recipient's details appear in the link.
export function receiptFor(user: string, order: string | undefined, digest: string) {
  return createHash("sha256").update(JSON.stringify([user, order ? "order" : "member", order || digest])).digest("hex").slice(0, 32);
}

export async function findShare(receipt: string, base = root()) {
  try {
    const files = await readdir(path.join(base, receipt));
    const file = files.find(name => /^[a-f0-9]{32}\.json$/.test(name));
    return file ? receipt + file.slice(0, 32) : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

// Called with the order or membership locked. Publish atomically to avoid partial reads.
export async function writeShared(receipt: string, record: Shared, base = root()) {
  const folder = path.join(base, receipt);
  await mkdir(folder, { mode: 0o700, recursive: true });
  const key = randomBytes(16).toString("hex");
  const temp = path.join(folder, key + ".tmp");
  try {
    await writeFile(temp, JSON.stringify(record), { flag: "wx", mode: 0o600 });
    await rename(temp, path.join(folder, key + ".json"));
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
  return receipt + key;
}

export async function readShared(token: string, base = root()): Promise<Shared | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  try {
    const json = await readFile(path.join(base, token.slice(0, 32), token.slice(32) + ".json"), "utf8");
    return JSON.parse(json);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
