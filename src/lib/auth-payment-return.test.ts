import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookies: vi.fn(), findSession: vi.fn(), updateSession: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: mocks.cookies, headers: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { session: { findFirst: mocks.findSession, updateMany: mocks.updateSession } } }));

import { getCurrentUser } from "./auth";
import { hashSessionToken, signSessionCookieValue } from "./auth-security";

describe("authentication session boundaries", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const token = "handoff-ticket-token";
    const sessionId = "normal-session";
    mocks.cookies.mockResolvedValue({
      get: vi.fn(() => ({ value: signSessionCookieValue(sessionId, token, "development-auth-secret") })),
    });
    mocks.findSession.mockResolvedValue({
      id: sessionId,
      userId: "user-1",
      tokenHash: hashSessionToken(token),
      userAgent: null,
      user: {
        status: "active",
        id: "user-1",
        email: "buyer@example.test",
        phone: null,
        nickname: "Buyer",
        avatar: null,
        role: "user",
        createdAt: new Date(),
        newsletterEmail: null,
        acceptEmailUpdates: false,
        googleSubject: null,
      },
    });
  });

  it("does not accept a payment-return ticket itself as a normal login session", async () => {
    const id = "zpay_return:order-1:nonce";
    mocks.cookies.mockResolvedValue({ get: () => ({ value: signSessionCookieValue(id, "handoff-ticket-token", "development-auth-secret") }) });
    mocks.findSession.mockResolvedValue({ id, user: { status: "active" } });
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(mocks.updateSession).not.toHaveBeenCalled();
  });

  it("returns the active user only while the same session is still valid", async () => {
    mocks.updateSession.mockResolvedValue({ count: 1 });
    await expect(getCurrentUser()).resolves.toMatchObject({ id: "user-1" });
    expect(mocks.updateSession).toHaveBeenCalledWith({
      where: {
        id: "normal-session", tokenHash: hashSessionToken("handoff-ticket-token"),
        revokedAt: null, expiresAt: { gt: expect.any(Date) },
      },
      data: { lastSeenAt: expect.any(Date) },
    });
  });

  it("treats a session removed or revoked between read and last-seen update as signed out", async () => {
    mocks.updateSession.mockResolvedValue({ count: 0 });
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(mocks.updateSession).toHaveBeenCalledOnce();
  });
});
