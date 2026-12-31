import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildZpaySignedParams } from "@/lib/zpay";
import { activateOrderFromZpayNotify } from "@/lib/zpay-orders";
import type { ZpayConfig } from "@/lib/zpay-config";
import { POST as checkout } from "./checkout/route";
import { GET as recover, POST as share } from "./share/route";
import { POST as open } from "./open/route";
import { authorizeFreeShare, boundOrders, canExport, hasFreeAccess, orderSelect } from "@/lib/words-2027/orders";
import { defaultLines, demoPhotos, fingerprint, type Letter } from "@/lib/words-2027/letter";

const fixture = vi.hoisted(() => ({ db: undefined as PrismaClient | undefined, user: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: fixture.user }));
vi.mock("@/lib/db", () => ({ get prisma() { return fixture.db; } }));
vi.mock("@/lib/admin-email-notifications", () => ({ sendNewOrderAdminEmail: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));

const url = process.env.ENHE_WORDS_TEST_DATABASE_URL;
if (url) {
  const target = new URL(url);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/enhe_words_2027_test") {
    throw new Error("Use an isolated local enhe_words_2027_test database.");
  }
}
const origin = "http://127.0.0.1:3188";
const config: ZpayConfig = {
  mode: "live", siteUrl: origin, apiBase: origin,
  pid: "local-words-fixture", key: "local-integration-key", defaultType: "wxpay",
};

function post(body: unknown) {
  return new Request(origin, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
}

// Run in an ephemeral test DB after scripts/seed-words-2027.ts.
describe.skipIf(!url)("Words payment and sharing on PostgreSQL", () => {
  let db: PrismaClient;
  let storage: string;
  let letter: Letter;
  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: url });
    fixture.db = db;
    storage = await mkdtemp(path.join(tmpdir(), "enhe-words-commerce-"));
    vi.stubEnv("PRIVATE_UPLOAD_DIR", storage);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin);
    const photos = await Promise.all(demoPhotos.map(async file =>
      "data:image/webp;base64," + (await readFile(path.join("public", file))).toString("base64"),
    ));
    letter = { to: "小禾", from: "好友", lines: defaultLines, photos, song: null };
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await db?.$disconnect();
    if (storage && path.dirname(storage) === path.resolve(tmpdir()) && path.basename(storage).startsWith("enhe-words-commerce-")) {
      await rm(storage, { recursive: true, force: true });
    }
  });

  async function readWithLink(url: string) {
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:3188\/online-tools\/newyear-card\/share#[a-f0-9]{64}$/);
    const token = url.split("#")[1];
    const opened = await open(post({ token }));
    expect(opened.status).toBe(200);
    expect(opened.headers.get("cache-control")).toContain("no-store");
    const received = await opened.json();
    expect(received).toMatchObject({ to: letter.to, from: letter.from, lines: letter.lines, song: null });
    expect(received.photos).toHaveLength(15);
    expect(new Set(received.photos).size).toBe(15);
    expect(received.photos.every((photo: string) => photo.startsWith("data:image/webp;base64,"))).toBe(true);
    expect(received).not.toHaveProperty("orderId");
    expect(received).not.toHaveProperty("userId");
    const wrong = token.slice(0, -1) + (token.endsWith("1") ? "2" : "1");
    expect((await open(post({ token: wrong }))).status).toBe(404);
    return token;
  }

  it("preserves one product and one active 2 yuan spec after seed reruns", async () => {
    const tool = await db.tool.findUniqueOrThrow({ where: { slug: "newyear-card" }, include: { priceSpecs: true } });
    expect(tool.name).toBe("特别想对你说");
    expect(tool.englishName).toBe("Just for You");
    expect(tool.onlineUrl).toBe("/online-tools/newyear-card");
    const active = tool.priceSpecs.filter(spec => spec.status === "active");
    expect(active).toHaveLength(1);
    expect(active[0].name).toBe("单次生成分享链接");
    expect(active[0].price.toFixed(2)).toBe("2.00");
  });

  it("gives active members and prior paid buyers free access, and closes it on expiry or refund", async () => {
    const buyer = await db.user.create({ data: { passwordHash: "local-fixture" } });
    fixture.user.mockResolvedValue(buyer);
    const source = await db.order.create({ data: {
      userId: buyer.id, orderNo: randomUUID(), orderType: "vip", amount: 99, orderStatus: "activated",
    } });
    const membership = await db.membership.create({
      data: { userId: buyer.id, sourceOrderId: source.id, vipType: "local", startTime: new Date(0), endTime: new Date(Date.now() + 86400000) },
    });
    const checkoutWork = () => checkout(post({ digest: "d".repeat(64), paymentMethod: "alipay" }));
    expect(await (await checkoutWork()).json()).toEqual({ free: true });
    expect(await db.order.count({ where: { userId: buyer.id, orderType: "software_download" } })).toBe(0);
    const authorize = () => db.$transaction(tx => authorizeFreeShare(buyer.id, tx));
    const usage = async () => (await db.membership.findUniqueOrThrow({ where: { id: membership.id } })).firstUsedAt;
    expect(await usage()).toBeNull();
    await expect(db.$transaction(async tx => {
      expect(await authorizeFreeShare(buyer.id, tx)).toBe(true);
      throw new Error("share failed");
    })).rejects.toThrow("share failed");
    expect(await usage()).toBeNull();
    expect(await authorize()).toBe(true);
    expect(await usage()).toBeInstanceOf(Date);
    await db.membership.update({ where: { id: membership.id }, data: { endTime: new Date(1) } });
    expect(await hasFreeAccess(buyer.id)).toBe(false);
    expect(await authorize()).toBe(false);

    const tool = await db.tool.findUniqueOrThrow({ where: { slug: "newyear-card" } });
    const oldOrder = await db.order.create({
      data: {
        userId: buyer.id, toolId: tool.id, orderNo: randomUUID(), paymentMethod: "wechat",
        toolPriceSpecName: "买断（跨年+春节通用）", orderType: "software_download", amount: 9.9,
      },
    });
    const paid = await activateOrderFromZpayNotify(buildZpaySignedParams({
      pid: config.pid, out_trade_no: oldOrder.orderNo, trade_no: randomUUID(),
      money: "9.90", type: "wxpay", trade_status: "TRADE_SUCCESS",
    }, config.key), { db, config });
    expect(paid.ok).toBe(true);
    expect(await (await checkoutWork()).json()).toEqual({ free: true });
    expect(await authorize()).toBe(true);
    await db.orderRefundRecord.create({ data: { orderId: oldOrder.id, status: "pending", reason: "local fixture", amount: 9.9 } });
    expect(await hasFreeAccess(buyer.id)).toBe(false);
    expect(await authorize()).toBe(false);
  }, 20_000);

  it("lets the cashier reconcile an expired pending order before charging again", async () => {
    const buyer = await db.user.create({ data: { passwordHash: "local-fixture" } });
    fixture.user.mockResolvedValue(buyer);
    const create = async () => (await checkout(post({ digest: "f".repeat(64), paymentMethod: "alipay" }))).json();
    const { orderId } = await create();
    await db.order.update({ where: { id: orderId }, data: { createdAt: new Date(0) } });
    expect((await create()).orderId).toBe(orderId);
    await db.order.update({ where: { id: orderId }, data: { orderStatus: "cancelled" } });
    expect((await create()).orderId).not.toBe(orderId);
  }, 20_000);

  it("shares a member's 15 photos without billing or requiring recipient login", async () => {
    const user = await db.user.create({ data: { passwordHash: "local-fixture" } });
    fixture.user.mockResolvedValue(user);
    expect((await share(post({ letter }))).status).toBe(403);
    await db.membership.create({
      data: { userId: user.id, vipType: "local", startTime: new Date(0), isLifetime: true },
    });
    const response = await share(post({ letter }));
    expect(response.status).toBe(200);
    const { url } = await response.json();
    expect(await db.order.count({ where: { userId: user.id } })).toBe(0);
    fixture.user.mockResolvedValue(null);
    expect((await share(post({ letter }))).status).toBe(401);
    await readWithLink(url);
  }, 20_000);

  it.each([1, 2])("preserves the %i yuan order snapshot for pending, paid and shared works", async amount => {
    const buyer = await db.user.create({ data: { passwordHash: "local-fixture" } });
    fixture.user.mockResolvedValue(buyer);
    const digest = await fingerprint(letter);
    const { orderId } = await (await checkout(post({ digest, paymentMethod: "alipay" }))).json();
    // Model an order issued before the same price specification moved to 2 yuan.
    if (amount === 1) await db.order.update({ where: { id: orderId }, data: { amount: 1 } });
    const resume = async () => (await checkout(post({ digest, paymentMethod: "alipay" }))).json();
    expect(await resume()).toEqual({ orderId, url: `/orders/${orderId}/pay` });
    const fetchLink = () => recover(new Request(origin + "/api/words-2027/share?orderId=" + orderId));
    expect((await share(post({ letter, orderId }))).status).toBe(403);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    const payment = await activateOrderFromZpayNotify(buildZpaySignedParams({
      pid: config.pid, out_trade_no: order.orderNo, trade_no: randomUUID(),
      money: amount.toFixed(2), type: "alipay", trade_status: "TRADE_SUCCESS",
    }, config.key), { db, config });
    expect(payment.ok).toBe(true);
    expect(await resume()).toEqual({ orderId, url: `/online-tools/newyear-card?orderId=${orderId}` });
    expect(await hasFreeAccess(buyer.id)).toBe(false);
    expect(await db.order.count({ where: { userId: buyer.id } })).toBe(1);
    expect((await share(post({ letter: { ...letter, to: "他人" }, orderId }))).status).toBe(403);
    const response = await share(post({ letter, orderId }));
    expect(response.status).toBe(200);
    const { url } = await response.json();
    expect(await (await fetchLink()).json()).toEqual({ url });
    expect(await (await share(post({ letter, orderId }))).json()).toEqual({ url });
    expect(await db.toolUsageLog.count({ where: { userId: buyer.id } })).toBe(1);
    fixture.user.mockResolvedValue(await db.user.create({ data: { passwordHash: "local-fixture" } }));
    expect(await (await fetchLink()).json()).toEqual({ url: null });
    expect((await share(post({ letter, orderId }))).status).toBe(403);
    fixture.user.mockResolvedValue(null);
    expect((await fetchLink()).status).toBe(401);
    const token = await readWithLink(url);
    await db.orderRefundRecord.create({ data: { orderId, status: "pending", reason: "local fixture", amount } });
    expect((await open(post({ token }))).status).toBe(404);
  }, 30_000);

  it("binds concurrent orders to local works, redelivers and honours refund holds", async () => {
    const buyer = await db.user.create({ data: { passwordHash: "local-fixture" } });
    fixture.user.mockResolvedValue(buyer);
    const digest = "a".repeat(64);
    const changed = "b".repeat(64);
    const create = async (work: string) => {
      const response = await checkout(post({ digest: work, paymentMethod: "wechat" }));
      expect(response.status).toBe(200);
      return response.json() as Promise<{ orderId: string; url: string }>;
    };
    const [{ orderId }, again] = await Promise.all([create(digest), create(digest)]);
    expect(again.orderId).toBe(orderId);
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.amount.toFixed(2)).toBe("2.00");
    const mayShare = (work = digest) => db.$transaction(async tx => {
      const current = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: orderSelect });
      return (await boundOrders(tx, buyer.id, work)).includes(orderId) && canExport(current, buyer.id);
    });
    expect(await mayShare()).toBe(false);

    const pay = (money: string) => activateOrderFromZpayNotify(buildZpaySignedParams({
      pid: config.pid, out_trade_no: order.orderNo, trade_no: randomUUID(),
      money, type: "wxpay", trade_status: "TRADE_SUCCESS",
    }, config.key), { db, config });
    expect((await pay("0.01")).ok).toBe(false);
    expect((await pay("1.00")).ok).toBe(false);
    expect((await pay("2.00")).ok).toBe(true);
    expect(await db.toolPurchase.count({ where: { userId: buyer.id } })).toBe(0);
    expect((await create(digest)).url).toBe(`/online-tools/newyear-card?orderId=${orderId}`);
    expect((await create(changed)).orderId).not.toBe(orderId);
    expect(await db.order.count({ where: { userId: buyer.id } })).toBe(2);
    expect(await mayShare(changed)).toBe(false);
    expect(await mayShare()).toBe(true);
    expect(await hasFreeAccess(buyer.id)).toBe(false);
    await db.orderRefundRecord.create({ data: { orderId, status: "pending", reason: "local fixture", amount: 2 } });
    expect(await mayShare()).toBe(false);
    expect((await checkout(post({ digest, paymentMethod: "alipay" }))).status).toBe(409);
  }, 20_000);
});
