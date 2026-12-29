import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    tool: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
    siteSetting: { findUnique: vi.fn(), upsert: vi.fn() },
    adminAuditLog: { create: vi.fn() },
  };
  return { tx, transaction: vi.fn(), admin: vi.fn(), path: vi.fn(), tag: vi.fn() };
});
vi.mock("@/lib/auth", () => ({ requireAdmin: m.admin }));
vi.mock("@/lib/db", () => ({ prisma: { $transaction: m.transaction } }));
vi.mock("@/lib/admin-audit", () => ({
  getAdminAuditRequestContext: async () => ({}),
  createAdminAuditCreateData: (record: unknown) => record,
}));
vi.mock("next/cache", () => ({ revalidatePath: m.path, revalidateTag: m.tag }));
import { setCatalogFeatured } from "./catalog-featured-action";

const product = (id: string, featured = true) => ({ id, name: "Product " + id, isHomeRecommended: featured });
beforeEach(() => {
  vi.resetAllMocks();
  m.transaction.mockImplementation(operation => operation(m.tx));
  m.admin.mockResolvedValue({ id: "admin-test" });
  m.tx.tool.findFirst.mockResolvedValue({ id: "new" });
  m.tx.tool.findMany.mockResolvedValue([product("one"), product("two")]);
  m.tx.siteSetting.findUnique.mockResolvedValue(null);
  m.tx.tool.updateMany.mockResolvedValue({ count: 1 });
  m.tx.tool.count.mockImplementation(async query => query.where.id.in.length);
});

describe("list-level featured products", () => {
  it("requires an administrator before accessing data", async () => {
    m.admin.mockRejectedValue(new Error("Forbidden"));
    await expect(setCatalogFeatured("ai_model", "new", true)).rejects.toThrow("Forbidden");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("rejects malformed choices and changes to other catalogs", async () => {
    expect(await setCatalogFeatured("ai_skill", "new", true)).toBe("invalid");
    expect(await setCatalogFeatured("software", "", true)).toBe("invalid");
    expect(await setCatalogFeatured("ai_model", "new", "false")).toBe("invalid");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("rejects a missing, unpublished or mismatched target", async () => {
    m.tx.tool.findFirst.mockResolvedValue(null);
    expect(await setCatalogFeatured("ai_model", "new", true)).toBe("unavailable");
    expect(m.tx.tool.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { type: "ai_model", status: "published", id: "new" },
    }));
    expect(m.tx.tool.updateMany).not.toHaveBeenCalled();
  });

  it("checks the global limit under a per-catalog transaction lock and rejects a fourth product", async () => {
    m.tx.tool.findMany.mockResolvedValue(["one", "two", "three"].map(id => product(id)));
    expect(await setCatalogFeatured("software", "new", true)).toBe("full");
    expect(m.tx.$queryRaw.mock.calls[0][0].sql).toContain("pg_advisory_xact_lock");
    expect(m.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(m.tx.tool.findMany.mock.invocationCallOrder[0]);
    expect(m.tx.tool.findMany.mock.calls[0][0].where).toEqual({ type: "software", status: "published" });
    expect(m.tx.tool.updateMany).not.toHaveBeenCalled();
    expect(m.tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it.each([["software", "/software"], ["ai_model", "/ai-models"]] as const)(
    "saves and audits %s changes and refreshes both languages",
    async (type, path) => {
      expect(await setCatalogFeatured(type, "new", true)).toBe("ok");
      expect(m.tx.tool.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ type, status: "published", id: { in: ["one", "two", "new"] } }),
        data: { isHomeRecommended: true },
      });
      expect(m.tx.adminAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
        adminId: "admin-test", targetId: "new", targetType: "tool", action: "tool.catalog_featured",
        metadata: expect.objectContaining({ type, featured: true, before: ["one", "two"], after: ["one", "two", "new"] }),
      }) });
      expect(m.path).toHaveBeenCalledWith(path);
      expect(m.path).toHaveBeenCalledWith("/en" + path);
      expect(m.path).toHaveBeenCalledWith("/admin" + path);
      expect(m.tag).toHaveBeenCalledWith("public-tools");
      expect(m.tx.siteSetting.upsert).toHaveBeenCalledTimes(type === "ai_model" ? 1 : 0);
    },
  );

  it("keeps the two remaining defaults on first model removal and remembers manual mode", async () => {
    m.tx.tool.findMany.mockResolvedValue(["one", "two", "three"].map(id => product(id, false)));
    expect(await setCatalogFeatured("ai_model", "two", false)).toBe("ok");
    expect(m.tx.tool.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ type: "ai_model", id: { in: ["one", "three"] } }),
      data: { isHomeRecommended: true },
    });
    expect(m.tx.siteSetting.upsert).toHaveBeenCalledOnce();
  });

  it("does not create another audit record for a replay", async () => {
    expect(await setCatalogFeatured("software", "one", true)).toBe("ok");
    expect(m.tx.tool.updateMany).not.toHaveBeenCalled();
    expect(m.tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("aborts the transaction if another operation takes a selected product offline", async () => {
    m.tx.tool.count.mockResolvedValue(2);
    await expect(setCatalogFeatured("ai_model", "new", true)).rejects.toThrow("Catalog selection changed");
    expect(m.tx.adminAuditLog.create).not.toHaveBeenCalled();
    expect(m.tag).not.toHaveBeenCalled();
  });
});
