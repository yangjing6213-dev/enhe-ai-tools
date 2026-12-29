import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  count: vi.fn(),
  pendingComments: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({
  prisma: { notification: { count: mocks.count }, comment: { count: mocks.pendingComments } },
}));

import { GET } from "./route";

describe("GET /api/user/notifications/unread-status", () => {
  const inboxRequest = new Request("http://localhost/api/user/notifications/unread-status");
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "user" });
    mocks.count.mockResolvedValue(1);
  });

  it("returns whether the signed-in user has unread messages without caching", async () => {
    const response = await GET(inboxRequest);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "private, no-store, max-age=0",
    );
    expect(await response.json()).toEqual({ hasUnread: true });
    expect(mocks.count).toHaveBeenCalledWith({
      where: { userId: "user-1", readAt: null, NOT: { type: { startsWith: "admin_" } } },
    });
  });

  it("checks transaction notifications and requests periodic refresh only for a current admin", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "user-1", role: "admin" });
    mocks.count.mockResolvedValueOnce(0);
    const response = await GET(inboxRequest);
    expect(await response.json()).toEqual({ hasUnread: false, refresh: true });
    expect(mocks.count).toHaveBeenCalledWith({
      where: { userId: "user-1", readAt: null },
    });
  });

  it("counts only the current administrator's transaction messages for the admin menu", async () => {
    const request = new Request("http://localhost/api/user/notifications/unread-status?scope=transactions");
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    expect(await (await GET(request)).json()).toEqual({ hasUnread: true, refresh: true });
    expect(mocks.count).toHaveBeenCalledWith({
      where: { userId: "admin-1", readAt: null, type: { startsWith: "admin_transaction_" } },
    });
    expect(await (await GET(request)).json()).toEqual({ hasUnread: false });
    expect(mocks.count).toHaveBeenCalledTimes(1);
  });

  it("keeps the review queue independent of read receipts and hides it from non-admins", async () => {
    const request = new Request("http://localhost/api/user/notifications/unread-status?scope=admin");
    expect(await (await GET(request)).json()).toEqual({ hasUnread: false });
    expect(mocks.pendingComments).not.toHaveBeenCalled();
    expect(mocks.count).not.toHaveBeenCalled();
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "admin-1", role: "admin" });
    mocks.count.mockResolvedValueOnce(0);
    mocks.pendingComments.mockResolvedValueOnce(31);
    const response = await GET(request);
    expect(await response.json()).toEqual({ hasUnread: false, refresh: true, pendingComments: 31 });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.pendingComments).toHaveBeenCalledWith({ where: { status: "pending" } });
    expect(mocks.count).toHaveBeenCalledWith({
      where: { userId: "admin-1", readAt: null, type: { startsWith: "admin_transaction_" } },
    });
  });

  it("does not show an unread indicator when every message was read", async () => {
    mocks.count.mockResolvedValueOnce(0);
    const response = await GET(inboxRequest);

    expect(await response.json()).toEqual({ hasUnread: false });
  });

  it("does not query message data for a visitor without an account session", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const response = await GET(inboxRequest);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ hasUnread: false });
    expect(mocks.count).not.toHaveBeenCalled();
  });
});
