import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mock = vi.hoisted(() => ({ user: vi.fn(), visible: vi.fn(), path: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mock.user }));
vi.mock("@/lib/order-delivery-service", () => ({ getDeliveryForViewer: mock.visible }));
vi.mock("@/lib/order-delivery-storage", () => ({ deliveryPath: mock.path }));

const id = "delivery-" + randomUUID();
const fileId = randomUUID();
const attachment = { id: fileId, fileName: "交付 1.mp4", fileSize: 10, mimeType: "video/mp4" };
function request(search = "", headers: Record<string, string> = {}) {
  return GET(new Request(`https://example.test/api/order-deliveries/${id}/${fileId}${search}`, { headers }),
    { params: Promise.resolve({ id, fileId }) });
}

describe("order attachment responses", () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "enhe-stream-"));
    await writeFile(join(root, fileId), "abcdefghij");
  });
  afterAll(async () => { if (root) await rm(root, { recursive: true, force: true }); });
  beforeEach(() => {
    vi.clearAllMocks();
    mock.user.mockResolvedValue({ role: "user", id: "buyer" });
    mock.visible.mockResolvedValue({ id, attachments: [attachment] });
    mock.path.mockReturnValue(join(root, fileId));
  });

  it("does not touch storage for anonymous, unrelated or mismatched requests", async () => {
    mock.user.mockResolvedValueOnce(null);
    expect((await request()).status).toBe(401);
    expect(mock.visible).not.toHaveBeenCalled();
    mock.visible.mockResolvedValueOnce(null);
    expect((await request()).status).toBe(404);
    mock.visible.mockResolvedValueOnce({ attachments: [{ ...attachment, id: randomUUID() }] });
    expect((await request()).status).toBe(404);
    expect(mock.path).not.toHaveBeenCalled();
  });
  it("supports video seeking without ever exposing a public asset URL", async () => {
    const res = await request("", { Range: "bytes=2-5" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("content-disposition")).toContain("inline");
    expect(await res.text()).toBe("cdef");
    expect((await request("", { Range: "bytes=100-" })).status).toBe(416);
  });
  it("forces document and explicit downloads, preserving the UTF-8 filename", async () => {
    const res = await request("?download=1");
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(res.headers.get("content-disposition")).toContain(encodeURIComponent(attachment.fileName));
    expect(await res.text()).toBe("abcdefghij");
    mock.visible.mockResolvedValueOnce({ attachments: [{ ...attachment, mimeType: "text/html" }] });
    const doc = await request();
    expect(doc.headers.get("content-type")).toBe("application/octet-stream");
    expect(doc.headers.get("content-disposition")).toContain("attachment");
    expect(doc.headers.get("x-content-type-options")).toBe("nosniff");
    await doc.text();
  });
});
