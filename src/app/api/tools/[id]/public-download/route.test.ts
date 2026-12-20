import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findTool: vi.fn(), updateTool: vi.fn(), updateFile: vi.fn(), transaction: vi.fn(), revalidateTag: vi.fn(),
  after: vi.fn<(callback: () => Promise<void>) => void>(), getCurrentUser: vi.fn(), track: vi.fn(),
}));
vi.mock("next/server", async importOriginal => ({ ...await importOriginal<typeof import("next/server")>(), after: mocks.after }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/analytics", () => ({ trackAnalyticsEvent: mocks.track }));
vi.mock("@/lib/db", () => ({ prisma: {
  tool: { findUnique: mocks.findTool },
  $transaction: mocks.transaction,
} }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));

import { GET, HEAD } from "./route";

const publicUrl = "https://downloads.example.test/free.zip";
const backupUrl = "https://backup.example.test/free.zip";
const prefetchHeaders: Array<Record<string, string>> = [
  { purpose: "prefetch" }, { "sec-purpose": "prefetch;prerender" },
  { "next-router-prefetch": "1" }, { "x-middleware-prefetch": "1" },
];
const params = { params: Promise.resolve({ id: "tool-free" }) };
const fixture = () => ({
  id: "tool-free", type: "software", status: "published", deliveryMode: "link",
  isDownloadPaid: false, downloadPrice: 0, priceSpecs: [],
  downloadFile: { id: "file-free", filePath: publicUrl, fileUrl: publicUrl },
});
let visitor = 0;
const request = (query = "?index=0", headers: Record<string, string> = {}) => new Request(
  `https://www.enhe-tech.com.cn/api/tools/tool-free/public-download${query}`,
  { headers: { "x-real-ip": `192.0.2.${visitor}`, ...headers } },
);

describe("public free download counting", () => {
  beforeEach(() => {
    visitor += 1;
    vi.resetAllMocks();
    mocks.findTool.mockResolvedValue(fixture());
    mocks.updateTool.mockResolvedValue({});
    mocks.updateFile.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (run: (tx: unknown) => Promise<unknown>) => run({
      tool: { update: mocks.updateTool }, file: { update: mocks.updateFile },
    }));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

  it("counts anonymous access to an authored free public file atomically before redirecting", async () => {
    const response = await GET(request(), params);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(publicUrl);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.updateTool).toHaveBeenCalledExactlyOnceWith({ where: { id: "tool-free" }, data: { downloadCount: { increment: 1 } } });
    expect(mocks.updateFile).toHaveBeenCalledExactlyOnceWith({ where: { id: "file-free" }, data: { downloadCount: { increment: 1 } } });
    expect(mocks.revalidateTag).toHaveBeenCalledExactlyOnceWith("public-tools");
    expect(mocks.updateFile.mock.invocationCallOrder[0]).toBeLessThan(mocks.revalidateTag.mock.invocationCallOrder[0]);
  });

  it.each([
    { session: "authenticated", userId: "user-1" },
    { session: "anonymous", userId: null },
    { session: "unavailable", userId: null },
  ])("attributes all three events after redirect using only the $session session", async ({ session, userId }) => {
    if (session === "unavailable") mocks.getCurrentUser.mockRejectedValueOnce(new Error("session lookup failed"));
    else mocks.getCurrentUser.mockResolvedValueOnce(userId ? { id: userId } : null);

    const response = await GET(request("?index=0", { "x-user-id": "spoofed" }), params);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(publicUrl);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.getCurrentUser).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();

    await mocks.after.mock.calls[0][0]();
    expect(mocks.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(mocks.track.mock.calls.map(([event]) => event.eventName)).toEqual([
      "product_download_requested", "product_download_access_granted", "product_download_response_prepared",
    ]);
    for (const [event] of mocks.track.mock.calls) {
      expect(event).toMatchObject({
        userId, entityType: "tool", entityId: "tool-free", path: "/api/tools/[id]/public-download",
        metadata: { responseKind: "public_redirect" }, networkContext: { ip: null, userAgent: null },
      });
    }
  });

  it("selects the requested entry only from the saved public link list", async () => {
    const content = `${publicUrl}\n${backupUrl}`;
    mocks.findTool.mockResolvedValue({ ...fixture(), downloadFile: { id: "file-free", filePath: content, fileUrl: content } });
    expect((await GET(request("?index=1"), params)).headers.get("location")).toBe(backupUrl);
    expect(mocks.updateTool).toHaveBeenCalledTimes(1);
  });

  it("encodes configured international URL paths before preparing the redirect", async () => {
    const url = "https://downloads.example.test/文件.zip";
    mocks.findTool.mockResolvedValue({ ...fixture(), downloadFile: { id: "file-free", filePath: url, fileUrl: url } });
    expect((await GET(request(), params)).headers.get("location")).toBe(new URL(url).href);
  });

  it.each(["?index=-1", "?index=1.5", "?index=abc", "?index=9007199254740992", "?index=0&index=1", "?index=0&url=https://evil.test", "?target=https://evil.test", "?index=0&ip=192.0.2.200", "?userId=spoofed"])("rejects invalid or arbitrary query %s without counting", async query => {
    const response = await GET(request(query), params);
    expect(response.status).toBe(400);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.findTool).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    null,
    { ...fixture(), status: "draft" },
    { ...fixture(), status: "offline" },
    { ...fixture(), isMemberOnly: true },
    { ...fixture(), deliveryMode: "how_to" },
    { ...fixture(), downloadFile: null },
    { ...fixture(), type: "ai_workflow" },
    { ...fixture(), isDownloadPaid: true, downloadPrice: 10 },
    { ...fixture(), isDownloadPaid: true, priceSpecs: [{ price: 5, status: "active" }] },
    { ...fixture(), type: "online", priceSpecs: [{ price: 5, status: "active" }] },
    { ...fixture(), type: "skill_learning", downloadPrice: 5 },
  ])("does not use the public route for unavailable or paid products %#", async tool => {
    mocks.findTool.mockResolvedValue(tool);
    expect((await GET(request(), params)).status).toBe(404);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    { filePath: "cos://private-bucket/object", fileUrl: publicUrl },
    { filePath: "/private-uploads/archive.zip", fileUrl: publicUrl },
    { filePath: `${publicUrl}?signature=secret`, fileUrl: `${publicUrl}?signature=secret` },
    { filePath: "http://downloads.example.test/file.zip", fileUrl: "http://downloads.example.test/file.zip" },
    { filePath: `下载说明：${publicUrl}`, fileUrl: `下载说明：${publicUrl}` },
  ])("rejects private, signed or non-public delivery content %#", async file => {
    mocks.findTool.mockResolvedValue({ ...fixture(), downloadFile: { id: "file-free", ...file } });
    expect((await GET(request(), params)).status).toBe(404);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not count an out-of-range link", async () => {
    expect((await GET(request("?index=1"), params)).status).toBe(404);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it.each(prefetchHeaders)("does not count or redirect prefetch requests %j", async headers => {
    expect((await GET(request("?index=0", headers), params)).status).toBe(204);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.findTool).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not process HEAD as a download", async () => {
    const response = await HEAD();
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET");
    expect(mocks.findTool).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("also refuses a non-GET request passed directly to the handler", async () => {
    const response = await GET(new Request("https://www.enhe-tech.com.cn/api/tools/tool-free/public-download?index=0", { method: "HEAD" }), params);
    expect(response.status).toBe(405);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("limits repeated requests from the same visitor and tool then admits a new window", async () => {
    vi.stubEnv("DOWNLOAD_RATE_LIMIT_MAX", "2");
    vi.stubEnv("DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS", "60");
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    expect((await GET(request(), params)).status).toBe(302);
    expect((await GET(request(), params)).status).toBe(302);
    const limited = await GET(request(), params);
    expect(limited.status).toBe(429);
    expect(mocks.after).toHaveBeenCalledTimes(2);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(limited.headers.get("retry-after")).toBe("60");
    now.mockReturnValue(160_000);
    expect((await GET(request(), params)).status).toBe(302);
    expect(mocks.transaction).toHaveBeenCalledTimes(3);
  });

  it("never redirects or invalidates cache after an unsuccessful counter transaction", async () => {
    mocks.transaction.mockRejectedValueOnce(new Error("database unavailable"));
    const response = await GET(request(), params);
    expect(response.status).toBe(503);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBeNull();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("database unavailable");
  });

  it("does not turn an already counted entry into a retry when cache invalidation fails", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.revalidateTag.mockImplementationOnce(() => { throw new Error("cache unavailable"); });
    const response = await GET(request(), params);
    expect(response.status).toBe(302);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledExactlyOnceWith("Public download catalog cache invalidation failed.");
  });

  it("does not expose database lookup failures or redirect to an unconfirmed destination", async () => {
    mocks.findTool.mockRejectedValueOnce(new Error("private connection information"));
    const response = await GET(request(), params);
    expect(response.status).toBe(503);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).not.toContain("private connection");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
