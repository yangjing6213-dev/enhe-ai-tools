import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ user: vi.fn(), send: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/admin-audit", () => ({ getAdminAuditRequestContext: async () => ({}) }));
vi.mock("@/lib/order-delivery-service", () => ({ sendOrderDelivery: mocks.send }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

const site = "https://example.test";
function request(headers = {}) {
  const data = new FormData();
  data.set("message", "test only");
  data.set("submissionId", randomUUID());
  data.set("userId", "untrusted");
  const req = new Request(site + "/api/admin/orders/test-order/delivery", {
    method: "POST", headers: { origin: site, "content-length": "600", ...headers }, body: data
  });
  return POST(req, { params: Promise.resolve({ id: "test-order" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "admin-id", role: "admin" });
  mocks.send.mockResolvedValue("delivery-test");
});

describe("administrator delivery endpoint", () => {
  it("rejects cross-origin, anonymous, non-admin and oversized uploads before storing anything", async () => {
    expect((await request({ origin: "https://another.example.test" })).status).toBe(403);
    mocks.user.mockResolvedValueOnce(null);
    expect((await request()).status).toBe(401);
    mocks.user.mockResolvedValueOnce({ id: "buyer", role: "user" });
    expect((await request()).status).toBe(403);
    expect((await request({ "content-length": String(120 * 1024 * 1024) })).status).toBe(413);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("uses the session administrator and route order, refreshing the original order and both inboxes", async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(mocks.send).toHaveBeenCalledWith(expect.anything(), "admin-id", "test-order", expect.any(FormData), {});
    for (const path of ["/admin/orders/test-order", "/orders/test-order", "/user", "/en/user"]) {
      expect(mocks.revalidate).toHaveBeenCalledWith(path);
    }
    expect(await response.json()).toEqual({ id: "delivery-test" });
  });
});
