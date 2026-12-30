import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findTicket: vi.fn(),
  findOrder: vi.fn(),
  consumeTicket: vi.fn(),
  createSession: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: { $transaction: mocks.transaction } }));

import { GET } from "./route";

const ticket = "a".repeat(43);
const params = { params: Promise.resolve({ ticket }) };

describe("ZPAY payment return handoff", () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.stubEnv("APP_URL", "https://www.enhe-tech.com.cn");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.resetAllMocks();
    mocks.findTicket.mockResolvedValue({
      id: "zpay_return:b3JkZXItMQ:nonce",
      userId: "user-1",
    });
    mocks.findOrder.mockResolvedValue({
      id: "order-1",
      userId: "user-1",
      orderStatus: "activated",
      paymentTransaction: { status: "paid" },
      user: { status: "active", email: "buyer@example.test", nickname: "Buyer", role: "user" },
    });
    mocks.consumeTicket.mockResolvedValue({ count: 1 });
    mocks.createSession.mockResolvedValue({ id: "session-2" });
    mocks.transaction.mockImplementation((callback) => callback({
      $queryRaw: vi.fn().mockResolvedValue([{ id: "order-1" }]),
      session: {
        findFirst: mocks.findTicket,
        updateMany: mocks.consumeTicket,
        create: mocks.createSession,
      },
      order: { findUnique: mocks.findOrder },
    }));
  });

  it.each(["MicroMessenger", "AlipayClient"])("returns %s to the public site behind the container proxy", async agent => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://checkout.example.test");
    const request = new Request(`http://0.0.0.0:3000/api/zpay/return/${ticket}?returnTo=https://unrelated.test`, {
      headers: { "user-agent": agent, "x-forwarded-host": "unrelated.test", host: "localhost:3000" },
    });
    const response = await GET(request, params);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://checkout.example.test/user");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toContain("enhe_session=");
  });

  it("starts an authenticated user-center session only after the order is paid", async () => {
    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}`), params);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://www.enhe-tech.com.cn/user");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toContain("enhe_session=");
    expect(response.headers.get("set-cookie")).toContain("enhe_header_user=");
    expect(mocks.consumeTicket).toHaveBeenCalledOnce();
    expect(mocks.createSession).toHaveBeenCalledOnce();
    expect(mocks.createSession.mock.calls[0][0].data.userId).toBe("user-1");
  });

  it("returns a confirmed Words order to its local editor, ignoring supplied destinations", async () => {
    mocks.findOrder.mockResolvedValue({
      userId: "user-1", orderStatus: "activated", paymentTransaction: { status: "paid" },
      user: { status: "active", role: "user" }, tool: { slug: "newyear-card" }, toolPriceSpecName: "单次生成分享链接",
    });
    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}?orderId=other`), params);
    expect(response.headers.get("location")).toBe("https://www.enhe-tech.com.cn/online-tools/newyear-card?orderId=order-1");
    expect(mocks.consumeTicket).toHaveBeenCalledOnce();
  });

  it("does not consume a ticket or start a session while payment is still pending", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "order-1",
      userId: "user-1",
      orderStatus: "pending_payment",
      paymentTransaction: { status: "pending" },
      user: { status: "active", email: "buyer@example.test", nickname: "Buyer", role: "user" },
    });

    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}?trade_status=TRADE_SUCCESS`), params);

    expect(response.status).toBe(202);
    const html = await response.text();
    expect(html).toMatch(/正在确认付款|payment confirmation/i);
    expect(html).toContain('href="/fonts/oppo-sans-4/oppo-sans-4.0-4f58dbaeaea7.ttf" as="font"');
    expect(html).toContain('font-family:"OPPO Sans 4.0"');
    expect(html).toContain('src:url("/fonts/oppo-sans-4/oppo-sans-4.0-4f58dbaeaea7.ttf")');
    expect(mocks.consumeTicket).not.toHaveBeenCalled();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("rejects reused return tickets without issuing another session", async () => {
    mocks.consumeTicket.mockResolvedValue({ count: 0 });

    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}`), params);

    expect(response.status).toBe(410);
    const html = await response.text();
    expect(html).toContain('href="/fonts/oppo-sans-4/oppo-sans-4.0-4f58dbaeaea7.ttf" as="font"');
    expect(html).toContain('font-family:"OPPO Sans 4.0"');
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("requires both an activated order and a confirmed transaction", async () => {
    mocks.findOrder.mockResolvedValue({
      userId: "user-1", orderStatus: "activated", paymentTransaction: { status: "pending" }, user: { status: "active" },
    });
    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}?trade_status=TRADE_SUCCESS`), params);
    expect(response.status).toBe(202);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.headers.has("location")).toBe(false);
    expect(mocks.consumeTicket).not.toHaveBeenCalled();
  });

  it("does not consume the handoff if the public destination is misconfigured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "missing-origin");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await GET(new Request(`http://localhost:3000/api/zpay/return/${ticket}`), params);
      expect(response.status).toBe(503);
      expect(response.headers.has("set-cookie")).toBe(false);
      expect(mocks.consumeTicket).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("rejects a ticket if the order belongs to a different account", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "order-1",
      userId: "someone-else",
      orderStatus: "activated",
      paymentTransaction: { status: "paid" },
      user: { status: "active", email: "other@example.test", nickname: "Other", role: "user" },
    });

    const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}`), params);

    expect(response.status).toBe(410);
    expect(mocks.consumeTicket).not.toHaveBeenCalled();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("uses the site font on the payment confirmation error page", async () => {
    mocks.transaction.mockRejectedValue(new Error("database unavailable"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await GET(new Request(`https://www.enhe-tech.com.cn/api/zpay/return/${ticket}`), params);
      const html = await response.text();

      expect(response.status).toBe(503);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(html).toContain('href="/fonts/oppo-sans-4/oppo-sans-4.0-4f58dbaeaea7.ttf" as="font"');
      expect(html).toContain('font-family:"OPPO Sans 4.0"');
    } finally {
      consoleError.mockRestore();
    }
  });
});
