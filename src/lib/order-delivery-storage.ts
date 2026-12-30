import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, statfs, unlink, writeFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { DeliveryError, deliveryMedia } from "@/lib/order-delivery";

export type StoredDeliveryAttachment = {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  position: number;
};

function privateRoot() {
  const dir = resolve(process.cwd(), process.env.PRIVATE_UPLOAD_DIR ?? "private-uploads", "order-deliveries");
  const publicDir = resolve(process.cwd(), "public");
  if (dir.startsWith(publicDir + sep) || process.env.ENHE_ADMIN_VISUAL_FIXTURE === "1") {
    throw new DeliveryError("私有存储尚未就绪。");
  }
  return dir;
}

// Only generated identifiers are used on disk. Never follow paths from form data or display names.
export function deliveryPath(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error("INVALID_DELIVERY_ID");
  return resolve(privateRoot(), id);
}

async function validateMedia(file: File) {
  const extension = extname(file.name).toLowerCase();
  const mime = deliveryMedia[extension as keyof typeof deliveryMedia];
  if (!mime) return "application/octet-stream";
  const invalid = new DeliveryError("图片或视频格式与内容不符，或文件已损坏，请重新选择。");
  if (mime.startsWith("image/")) {
    if (file.size > 10 * 1024 * 1024) throw new DeliveryError("单张图片请控制在 10 MB 以内。");
    const meta = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 24_000_000, animated: true, failOn: "warning"
    }).metadata().catch(() => null);
    if (!meta?.width || !meta.height || meta.width * meta.height > 24_000_000 ||
      (meta.pages ?? 1) > 100 || mime !== `image/${meta.format}`) throw invalid;
  } else {
    const header = Buffer.from(await file.slice(0, 4096).arrayBuffer());
    if (extension === ".mp4") {
      const size = header.length >= 16 ? header.readUInt32BE(0) : 0;
      if (size < 16 || size > header.length || header.toString("ascii", 4, 8) !== "ftyp" ||
        !/(isom|iso[2-9]|mp4[12]|avc1|dash|M4V |msdh|msix)/.test(header.toString("ascii", 8, size))) throw invalid;
    } else if (header.length < 11 || header.readUInt32BE() !== 0x1a45dfa3 ||
      !header.includes(Buffer.from("4282847765626d", "hex"))) throw invalid;
  }
  return mime;
}

export async function discardDeliveryFiles(files: Pick<StoredDeliveryAttachment, "id">[]) {
  for (const file of files) {
    await unlink(deliveryPath(file.id)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") console.error("[order-delivery] Could not remove unused upload", file.id);
    });
  }
}

export async function storeDeliveryFiles(files: File[]) {
  const saved: StoredDeliveryAttachment[] = [];
  if (!files.length) return saved;
  const dir = privateRoot();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const disk = await statfs(dir);
  if (disk.bavail * disk.bsize - files.reduce((n, file) => n + file.size, 0) < 5 * 1024 ** 3) {
    throw new DeliveryError("私有存储可用空间不足，暂不能发送附件。");
  }
  try {
    for (const file of files) {
      const mimeType = await validateMedia(file);
      const id = randomUUID();
      const handle = await open(deliveryPath(id), "wx", 0o600);
      saved.push({ id, fileName: file.name, fileSize: file.size, mimeType, position: saved.length });
      try {
        const reader = file.stream().getReader();
        for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
          await handle.writeFile(chunk.value);
        }
        if ((await handle.stat()).size !== file.size) throw new DeliveryError("附件保存不完整，请重试。");
      } finally {
        await handle.close();
      }
    }
    return saved;
  } catch (error) {
    await discardDeliveryFiles(saved);
    throw error;
  }
}

const documentSchema = z.object({
  version: z.literal(1),
  orderId: z.string(),
  recipientId: z.string(),
  message: z.string(),
  attachments: z.array(z.object({
    id: z.uuid(), fileName: z.string(), fileSize: z.number().int().positive(),
    mimeType: z.string(), position: z.number().int()
  }))
});

// Delivery text and filenames stay in the persistent private volume, not in the
// expiring notification or in the administrator audit trail.
export async function saveDeliveryDocument(orderId: string, recipientId: string, message: string, files: File[]) {
  const id = randomUUID();
  const attachments = await storeDeliveryFiles(files);
  try {
    if (!attachments.length) await mkdir(privateRoot(), { recursive: true, mode: 0o700 });
    const document = { version: 1, orderId, recipientId, message, attachments };
    await writeFile(deliveryPath(id), JSON.stringify(document), { flag: "wx", mode: 0o600 });
    return { id, attachments };
  } catch (error) {
    await discardDeliveryFiles(attachments);
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") await discardDeliveryFiles([{ id }]);
    throw error;
  }
}

export async function readDeliveryDocument(id: string, orderId: string, recipientId: string) {
  const document = documentSchema.parse(JSON.parse(await readFile(deliveryPath(id), "utf8")));
  if (document.orderId !== orderId || document.recipientId !== recipientId) throw new Error("DELIVERY_SCOPE_MISMATCH");
  return { message: document.message, attachments: document.attachments };
}
