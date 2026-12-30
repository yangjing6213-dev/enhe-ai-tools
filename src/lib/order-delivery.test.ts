import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canSendOrderDelivery, canReceiveOrderDelivery, parseDelivery } from "@/lib/order-delivery";
import { deliveryPath, storeDeliveryFiles, discardDeliveryFiles } from "@/lib/order-delivery-storage";

const order = { orderStatus: "paid", paymentTransaction: null, refundRecords: [] };
const txt = new File(["hello"], "文档.txt", { type: "text/plain" });
const input = (message = "", ...files: File[]) => {
  const form = new FormData();
  form.set("message", message);
  form.set("submissionId", randomUUID());
  for (const file of files) form.append("attachments", file);
  return form;
};

describe("order delivery rules", () => {
  it("ships paid or activated orders only and stops during an unresolved refund", () => {
    expect(canSendOrderDelivery(order)).toBe(true);
    expect(canSendOrderDelivery({ ...order, orderStatus: "activated", refundRecords: [{ status: "rejected" }] })).toBe(true);
    for (const orderStatus of ["pending_payment", "pending_review", "rejected", "cancelled", "refunded"]) {
      expect(canSendOrderDelivery({ ...order, orderStatus })).toBe(false);
      expect(canReceiveOrderDelivery({ ...order, orderStatus })).toBe(false);
    }
    for (const status of ["pending", "completed"]) {
      expect(canSendOrderDelivery({ ...order, refundRecords: [{ status }] })).toBe(false);
    }
    expect(canSendOrderDelivery({ ...order, paymentTransaction: { refundState: "dispatching" } })).toBe(false);
    expect(canSendOrderDelivery({ ...order, paymentTransaction: { refundRecordId: "pending", refundState: null } })).toBe(false);
    expect(canReceiveOrderDelivery({ ...order, paymentTransaction: { status: "refunded", refundState: null } })).toBe(false);
    expect(canReceiveOrderDelivery({ ...order, paymentTransaction: { refundState: "provider_succeeded" } })).toBe(false);
    expect(canReceiveOrderDelivery({ ...order, refundRecords: [{ status: "completed" }] })).toBe(false);
  });

  it("accepts text only, attachments only and mixed deliveries; validates the whole batch", () => {
    expect(parseDelivery(input("  购买说明\n第二行  ")).message).toBe("购买说明\n第二行");
    expect(parseDelivery(input("", txt)).files).toHaveLength(1);
    expect(parseDelivery(input("说明", txt)).files[0].name).toBe("文档.txt");
    expect(() => parseDelivery(input(" "))).toThrow();
    expect(() => parseDelivery(input("x".repeat(5001)))).toThrow();
    expect(() => parseDelivery(input("", txt, txt, txt, txt, txt, txt))).toThrow();
    expect(() => parseDelivery(input("正文", new File([], "empty.txt")))).toThrow();
    expect(() => parseDelivery(input("正文", new File(["<svg/>"], "image.svg")))).toThrow();
    expect(() => parseDelivery(input("正文", new File(["bad"], "../file.txt")))).toThrow();
    const bad = input("说明");
    bad.set("submissionId", "invalid");
    expect(() => parseDelivery(bad)).toThrow();
  });
});

describe("private delivery attachments", () => {
  let root: string;
  async function setup() {
    root = await mkdtemp(join(tmpdir(), "enhe-delivery-"));
    vi.stubEnv("PRIVATE_UPLOAD_DIR", root);
  }
  afterEach(async () => {
    vi.unstubAllEnvs();
    if (root) await rm(root, { recursive: true, force: true });
  });

  it("keeps the original bytes and uses generated names even for repeated filenames", async () => {
    await setup();
    const bytes = await sharp({ create: { width: 4, height: 3, channels: 3, background: "#1155cc" } }).png().toBuffer();
    const image = new File([new Uint8Array(bytes)], "照片.png", { type: "image/png" });
    const attachments = await storeDeliveryFiles([txt, image, txt]);
    expect(attachments[0].id).not.toBe(attachments[2].id);
    expect(attachments[1].mimeType).toBe("image/png");
    expect(await readFile(deliveryPath(attachments[1].id))).toEqual(bytes);
    expect(() => deliveryPath("../file.txt")).toThrow();
    await discardDeliveryFiles(attachments);
    expect(await readdir(join(root, "order-deliveries"))).toEqual([]);
  });

  it("rejects misleading media and removes any partly saved batch", async () => {
    await setup();
    for (const file of [new File(["bad"], "x.png", { type: "image/png" }), new File(["bad"], "x.mp4", { type: "video/mp4" })]) {
      await expect(storeDeliveryFiles([txt, file])).rejects.toThrow();
      expect(await readdir(join(root, "order-deliveries"))).toEqual([]);
    }
  });
});
