import { extname } from "node:path";
import { z } from "zod";
import { isUploadExtensionAllowed } from "@/lib/storage";

export const deliveryMaxBytes = 100 * 1024 * 1024;
export const deliveryMaxFiles = 5;
export const deliveryMaxCharacters = 5000;
export const deliveryMedia = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".gif": "image/gif", ".mp4": "video/mp4", ".webm": "video/webm"
};
export const deliveryExtensions = [
  ...Object.keys(deliveryMedia), ".pdf", ".txt", ".csv", ".docx", ".xlsx", ".pptx", ".zip", ".rar", ".7z", ".mov", ".m4v"
].filter(extension => isUploadExtensionAllowed("file" + extension));

export type DeliveryOrder = {
  orderStatus: string;
  refundRecords: { status: string }[];
  paymentTransaction: { status?: string; refundRecordId?: string | null; refundState: string | null } | null;
};

export function canReceiveOrderDelivery(order: DeliveryOrder) {
  return ["paid", "activated"].includes(order.orderStatus)
    && order.paymentTransaction?.status !== "refunded"
    && !order.refundRecords.some(record => record.status === "completed")
    && !["provider_succeeded", "finalize_retry", "finalized"].includes(order.paymentTransaction?.refundState ?? "");
}

export function canSendOrderDelivery(order: DeliveryOrder) {
  return canReceiveOrderDelivery(order)
    && order.refundRecords.every(record => record.status === "rejected")
    && ((!order.paymentTransaction?.refundState && !order.paymentTransaction?.refundRecordId)
      || order.paymentTransaction?.refundState === "provider_rejected");
}

export class DeliveryError extends Error {}

export function parseDelivery(form: FormData) {
  const submissionId = z.uuid().safeParse(form.get("submissionId"));
  if (!submissionId.success) throw new DeliveryError("发货表单已失效，请刷新页面。");
  const raw = form.get("message") ?? "";
  if (typeof raw !== "string" || raw.includes("\0") || raw.length > deliveryMaxCharacters) {
    throw new DeliveryError("请检查发货文案，最多可填写 5000 个字符。");
  }
  const message = raw.trim();
  const files: File[] = [];
  let bytes = 0;
  for (const entry of form.getAll("attachments")) {
    if (typeof entry === "string") throw new DeliveryError("附件无效，请重新选择。");
    if (!entry.name && !entry.size) continue;
    if (!entry.size) throw new DeliveryError("附件为空，请重新选择。");
    if (entry.name.length > 180 || /[\\/\p{Cc}\p{Cf}]/u.test(entry.name) ||
      !deliveryExtensions.includes(extname(entry.name).toLowerCase())) {
      throw new DeliveryError("请检查文件名与格式。其他格式可以打包为 ZIP 后发送。");
    }
    bytes += entry.size;
    if (bytes > deliveryMaxBytes || files.length >= deliveryMaxFiles) {
      throw new DeliveryError("每次最多发送 5 个附件，合计不超过 100 MB。");
    }
    files.push(entry);
  }
  if (!message && files.length === 0) throw new DeliveryError("请填写发货文案或添加附件。");
  return { submissionId: submissionId.data, files, message };
}
