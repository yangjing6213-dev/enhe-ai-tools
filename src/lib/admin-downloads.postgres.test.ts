import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAdminDownloadHistory } from "@/lib/admin-dashboard-data";
import { productDeliveryMeasurementVersion } from "@/lib/product-delivery-metrics";

const url = process.env.SEO_AUDIT_TEST_DATABASE_URL;
if (url && (!["localhost", "127.0.0.1"].includes(new URL(url).hostname) || !/test/.test(new URL(url).pathname))) {
  throw new Error("Download history tests require a dedicated local test database.");
}

describe.skipIf(!url)("admin download history", () => {
  const tag = randomUUID();
  const now = new Date("2026-01-02T02:00:00Z");
  let db: PrismaClient;
  let customer: string;
  let toolId: string;
  let fileId: string;

  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: url });
    const account = (name: string, role: "user" | "admin", isTestData = false) => db.user.create({
      data: { nickname: tag + name, passwordHash: "test-only", role, isTestData },
    });
    const user = await account("anna", "user");
    const admin = await account("staff", "admin");
    const test = await account("test", "user", true);
    customer = user.id;
    const tool = await db.tool.create({ data: {
      name: tag + "模型", type: "ai_model", slug: tag, englishName: tag + "Local model",
      content: "fixture", shortDescription: "fixture", status: "offline",
    } });
    toolId = tool.id;
    fileId = (await db.file.create({ data: { fileName: "private.zip", filePath: "never-display" } })).id;
    const response = {
      eventName: "product_download_response_prepared", entityType: "tool", entityId: tool.id,
      userId: user.id, path: "/api/tools/[id]/download", createdAt: now,
      metadata: { measurementVersion: productDeliveryMeasurementVersion, automated: false },
    };
    await db.analyticsEvent.createMany({ data: [
      response, { ...response, path: "/api/tools/[id]/public-download", userId: null },
      { ...response, userId: admin.id, path: "/api/tools/[id]/public-download" },
      { ...response, userId: test.id }, { ...response, createdAt: new Date(now.getTime() + 1) },
      { ...response, metadata: { ...response.metadata, automated: true } },
      { ...response, eventName: "product_download_request_failed" },
      { ...response, eventName: "product_download_access_granted" },
      { ...response, metadata: { ...response.metadata, isTestData: true } },
    ] });
    await db.downloadLog.createMany({ data: [
      ...Array.from({ length: 11 }, () => ({ userId: user.id, toolId, fileId, createdAt: now, ip: "192.0.2.1" })),
      { userId: test.id, toolId, fileId, createdAt: now },
    ] });
  });

  afterAll(async () => {
    if (toolId) {
      await db.analyticsEvent.deleteMany({ where: { entityId: toolId } });
      await db.downloadLog.deleteMany({ where: { toolId } });
      await db.tool.delete({ where: { id: toolId } });
    }
    if (fileId) await db.file.delete({ where: { id: fileId } });
    await db.user.deleteMany({ where: { nickname: { startsWith: tag } } });
    await db.$disconnect();
  });

  it("links users to their products, keeps unlinked responses separate, and excludes test, failed and automated requests", async () => {
    const result = await getAdminDownloadHistory({ downloadQ: tag + "LOCAL" }, db, now);
    expect(result.total).toBe(3);
    expect(result.rows).toContainEqual(expect.objectContaining({
      user: null, kind: "public", tool: expect.objectContaining({ id: toolId }),
    }));
    expect(result.rows).toContainEqual(expect.objectContaining({
      user: { id: customer, nickname: tag + "anna", role: "user" }, kind: "protected",
    }));
    const staff = await getAdminDownloadHistory({ downloadRole: "admin", downloadQ: tag }, db, now);
    expect(staff.rows.map(row => row.user?.nickname)).toEqual([tag + "staff"]);
    const byName = await getAdminDownloadHistory({ downloadQ: tag + "anna" }, db, now);
    expect(byName.rows.map(row => row.tool?.name)).toEqual([tag + "模型"]);
  });

  it("paginates matching access logs deterministically, including delisted products and excluding network details", async () => {
    const filter = { downloadView: "access", downloadQ: tag + "模型" };
    const first = await getAdminDownloadHistory(filter, db, now);
    const second = await getAdminDownloadHistory({ ...filter, downloadPage: "999" }, db, now);
    expect([first.total, first.rows.length, second.page, second.rows.length]).toEqual([11, 10, 2, 1]);
    expect(new Set([...first.rows, ...second.rows].map(row => row.id)).size).toBe(11);
    expect(first.rows[0].tool?.status).toBe("offline");
    expect(JSON.stringify(first.rows)).not.toMatch(/192\.0\.2\.1|never-display|passwordHash|userAgent|fileId/);
    expect((await getAdminDownloadHistory({ ...filter, downloadQ: tag + "%" }, db, now)).total).toBe(0);
  });
});
