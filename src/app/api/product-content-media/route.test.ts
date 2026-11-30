import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ tool: vi.fn(), sign: vi.fn(), currentUser: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { tool: { findFirst: mocks.tool } } }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.currentUser }));
vi.mock("@/lib/storage", async (original) => ({
  ...await original<typeof import("@/lib/storage")>(), getSecureCosMediaUrl: mocks.sign,
}));

import { GET } from "./route";

const source = (key: string) => `https://bucket.cos.region.myqcloud.com/${key}`;
const request = (src: string, toolId = "published-tool") => new Request(`https://site.example/api/product-content-media?toolId=${encodeURIComponent(toolId)}&src=${encodeURIComponent(src)}`);
const previewRequest = (src: string, query = "") => new Request(`https://site.example/api/product-content-media?preview=1&src=${encodeURIComponent(src)}${query}`);

describe("published product introduction media access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("TENCENT_COS_BUCKET", "bucket");
    vi.stubEnv("TENCENT_COS_REGION", "region");
    mocks.tool.mockResolvedValue(null);
    mocks.currentUser.mockResolvedValue(null);
    mocks.sign.mockResolvedValue(new URL("https://bucket.cos.region.myqcloud.com/files/media.png?signed=fixture"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { key: "files/image.webp", marker: "!" },
    { key: "files/animation.gif", marker: "!" },
    { key: "tool-cover-product/image.png", marker: "!" },
    { key: "tool-product-product/image.jpg", marker: "!" },
    { key: "files/demo.mp4", marker: "!video" },
    { key: "tool-videos/demo.webm", marker: "!video" },
  ])("signs only an embedded published product media object: $key", async ({ key, marker }) => {
    const src = source(key);
    mocks.tool.mockResolvedValue({ content: `Before\n\n${marker}[Uploaded media](${src})\n\nAfter` });
    const response = await GET(request(src));
    expect(response.status).toBe(307);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("location")).toContain("signed=fixture");
    expect(mocks.tool).toHaveBeenCalledExactlyOnceWith({ where: { id: "published-tool", status: "published" }, select: { content: true } });
    expect(mocks.sign).toHaveBeenCalledExactlyOnceWith(src);
  });

  it.each([
    "https://bucket.cos.region.tencentcos.cn/files/image.png",
    "https://bucket.cos.region.myqcloud.com/files/image.png?old-signature=expired",
  ])("renews configured COS aliases and previously signed references: %s", async (src) => {
    mocks.tool.mockResolvedValue({ content: `![Media](${src})` });
    expect((await GET(request(src))).status).toBe(307);
    expect(mocks.sign).toHaveBeenCalledExactlyOnceWith(src);
  });

  it.each(["", "../tool", "x".repeat(101), "tool id"])("requires a valid product id: %s", async (toolId) => {
    expect((await GET(request(source("files/image.png"), toolId))).status).toBe(400);
    expect(mocks.tool).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it("requires both product id and media source", async () => {
    expect((await GET(new Request("https://site.example/api/product-content-media"))).status).toBe(400);
    expect((await GET(request(""))).status).toBe(400);
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it.each([
    "payment-proofs/private.png", "forum-media/private.mp4", "chat-media/private.png", "ai-skills/paid.zip",
    "files/installer.zip", "files/../files/image.png", "files/%2e%2e/private.png", "files/%252e%252e/private.png",
    "files/folder%2Fimage.png", "files//image.png", "files/./image.png", "files/image%00.png",
  ])("does not sign private namespaces, downloads, or unsafe keys: %s", async (key) => {
    expect((await GET(request(source(key)))).status).toBe(404);
    expect(mocks.tool).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it.each([
    "https://other.cos.region.myqcloud.com/files/image.png", "https://tracker.example/files/image.png",
    "https://bucket.cos.region.myqcloud.com.evil.test/files/image.png", "https://user:pass@bucket.cos.region.myqcloud.com/files/image.png",
    "https://bucket.cos.region.myqcloud.com:444/files/image.png", "javascript:alert(1)", "//bucket.cos.region.myqcloud.com/files/image.png",
  ])("rejects unconfigured or unsafe origins: %s", async (src) => {
    expect((await GET(request(src))).status).toBe(404);
    expect(mocks.tool).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it("does not sign an unknown or unpublished product", async () => {
    expect((await GET(request(source("files/image.png")))).status).toBe(404);
    expect(mocks.tool).toHaveBeenCalledWith({ where: { id: "published-tool", status: "published" }, select: { content: true } });
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it.each([
    (src: string) => `Mentioned only as text: ${src}`,
    (src: string) => `[Download](${src})`,
    (src: string) => `\`\`\`markdown\n![Code example](${src})\n\`\`\``,
    (_src: string) => `![Another image](${source("files/other.png")})`,
  ])("requires the exact media reference outside fenced code", async (body) => {
    const src = source("files/image.png");
    mocks.tool.mockResolvedValue({ content: body(src) });
    expect((await GET(request(src))).status).toBe(404);
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it.each([
    { key: "files/image.png", marker: "!video" },
    { key: "files/demo.mp4", marker: "!" },
    { key: "tool-cover-product/demo.mp4", marker: "!video" },
    { key: "tool-videos/image.png", marker: "!" },
  ])("checks media kind against extension and namespace: $key", async ({ key, marker }) => {
    const src = source(key);
    mocks.tool.mockResolvedValue({ content: `${marker}[Media](${src})` });
    expect((await GET(request(src))).status).toBe(404);
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it("fails closed when signing is unavailable or throws", async () => {
    const src = source("files/image.png");
    mocks.tool.mockResolvedValue({ content: `![Media](${src})` });
    mocks.sign.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Storage unavailable"));
    expect((await GET(request(src))).status).toBe(404);
    expect((await GET(request(src))).status).toBe(404);
  });

  describe("administrator draft preview", () => {
    it.each(["files/draft.png", "files/draft.mp4"])("lets an authenticated administrator preview an unsaved upload: %s", async (key) => {
      const src = source(key);
      mocks.currentUser.mockResolvedValue({ id: "admin", role: "admin" });
      const response = await GET(previewRequest(src));
      expect(response.status).toBe(307);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(mocks.currentUser).toHaveBeenCalledOnce();
      expect(mocks.tool).not.toHaveBeenCalled();
      expect(mocks.sign).toHaveBeenCalledExactlyOnceWith(src);
    });

    it("can preview a draft with an optional valid product id without requiring publication", async () => {
      mocks.currentUser.mockResolvedValue({ id: "admin", role: "admin" });
      expect((await GET(previewRequest(source("files/draft.png"), "&toolId=draft-tool"))).status).toBe(307);
      expect(mocks.tool).not.toHaveBeenCalled();
    });

    it.each([
      { actor: null, status: 401 },
      { actor: { id: "member", role: "user" }, status: 403 },
    ])("rejects preview without an administrator session: $status", async ({ actor, status }) => {
      mocks.currentUser.mockResolvedValue(actor);
      const response = await GET(previewRequest(source("files/draft.png"), "&toolId=published-tool&role=admin"));
      expect(response.status).toBe(status);
      expect(mocks.tool).not.toHaveBeenCalled();
      expect(mocks.sign).not.toHaveBeenCalled();
    });

    it("does not trust an administrator role supplied in a request header", async () => {
      const response = await GET(new Request(previewRequest(source("files/draft.png")), { headers: { "x-role": "admin" } }));
      expect(response.status).toBe(401);
      expect(mocks.sign).not.toHaveBeenCalled();
    });

    it.each(["payment-proofs/private.png", "forum-media/private.mp4", "chat-media/private.png", "files/download.zip", "files/%2e%2e/private.png"])("still rejects forbidden preview sources: %s", async (key) => {
      mocks.currentUser.mockResolvedValue({ id: "admin", role: "admin" });
      expect((await GET(previewRequest(source(key)))).status).toBe(404);
      expect(mocks.currentUser).not.toHaveBeenCalled();
      expect(mocks.sign).not.toHaveBeenCalled();
    });

    it("validates preview parameters before authorization", async () => {
      mocks.currentUser.mockResolvedValue({ id: "admin", role: "admin" });
      expect((await GET(previewRequest(""))).status).toBe(400);
      expect((await GET(previewRequest(source("files/draft.png"), "&toolId=../tool"))).status).toBe(400);
      expect(mocks.currentUser).not.toHaveBeenCalled();
      expect(mocks.sign).not.toHaveBeenCalled();
    });

    it("does not enable preview for other flag values", async () => {
      mocks.currentUser.mockResolvedValue({ id: "admin", role: "admin" });
      expect((await GET(new Request(`https://site.example/api/product-content-media?preview=true&src=${encodeURIComponent(source("files/draft.png"))}`))).status).toBe(400);
      expect(mocks.currentUser).not.toHaveBeenCalled();
      expect(mocks.sign).not.toHaveBeenCalled();
    });
  });
});
