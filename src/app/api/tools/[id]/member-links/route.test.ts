import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), find: vi.fn(), user: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { tool: { findFirst: mocks.find } } }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/membership", () => ({ authorizeMemberDelivery: mocks.authorize }));

import { POST } from "./route";

describe("member model delivery", () => {
  const id = "cmxju1z4l00f0nv018ywsxfpg";
  const request = () => POST(
    new Request(`https://www.enhe-tech.com.cn/api/tools/${id}/member-links?locale=en`, { method: "POST" }),
    { params: Promise.resolve({ id }) },
  );

  it("returns the protected model entry alongside existing links only after a current membership check", async () => {
    const content = "Mirror: https://example.org/share";
    mocks.find.mockResolvedValue({ downloadFile: { filePath: content, fileUrl: content } });
    mocks.user.mockResolvedValueOnce(null).mockResolvedValue({ id: "member" });
    mocks.authorize.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect((await request()).status).toBe(401);
    const denied = await request();
    expect(denied.status).toBe(403);
    expect(await denied.text()).not.toMatch(/example\.org|asset=/);
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const delivered = (await response.json()).content;
    expect(delivered).toContain(content);
    expect(delivered).toContain("ENHE download");
    expect(delivered).toContain(`/api/tools/${id}/download?asset=qwen-image`);
    expect(delivered).not.toMatch(/myqcloud|q-signature/);
  });
});
