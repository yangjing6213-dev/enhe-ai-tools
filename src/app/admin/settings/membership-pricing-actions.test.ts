import { beforeEach, describe, expect, it, vi } from "vitest";
import { membershipPlans } from "@/lib/membership-plans";
import { saveMembershipPricingAction } from "./membership-pricing-actions";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(), csrf: vi.fn(), update: vi.fn(), upsert: vi.fn(), audit: vi.fn(),
  invalidate: vi.fn(), lock: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/csrf", () => ({ assertValidCsrfToken: mocks.csrf }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.invalidate, revalidateTag: mocks.invalidate }));
vi.mock("@/lib/db", () => ({ prisma: {
  $transaction: (run: (tx: unknown) => unknown) => run({
    $queryRaw: mocks.lock,
    vipPlan: { findMany: () => membershipPlans.map(plan => ({ id: plan.id, price: plan.amount })), update: mocks.update },
    siteSetting: { findUnique: () => null, upsert: mocks.upsert },
    adminAuditLog: { create: mocks.audit },
  }),
} }));

function fields() {
  const form = new FormData();
  form.set("csrfToken", "fixture");
  form.set("revision", "99,199,299,true");
  form.set("advanced", "88.9");
  form.set("super", "188");
  form.set("ultimate", "300");
  return form;
}

const save = (data: FormData) => saveMembershipPricingAction({ status: "idle", message: "" }, data);

describe("membership pricing administration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.admin.mockResolvedValue({ id: "test-admin" });
  });

  it("checks administrator and form credentials before database changes", async () => {
    mocks.admin.mockRejectedValueOnce(new Error("denied"));
    await expect(save(fields())).rejects.toThrow("denied");
    mocks.csrf.mockRejectedValueOnce(new Error("expired"));
    await expect(save(fields())).rejects.toThrow("expired");
    expect(mocks.lock).not.toHaveBeenCalled();
  });

  it("rejects invalid prices and outdated edits without any partial updates", async () => {
    for (const [key, value] of [["super", "0.001"], ["advanced", "0"], ["revision", "99,199,299,false"]]) {
      const data = fields();
      data.set(key, value);
      expect((await save(data)).status).toBe("error");
    }
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("records old and new prices and the toggle in the same transaction", async () => {
    expect((await save(fields())).status).toBe("success");
    expect(mocks.csrf).toHaveBeenCalledWith("fixture");
    expect(mocks.update).toHaveBeenCalledTimes(3);
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: membershipPlans[0].id }, data: { price: 88.9 } });
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: "false" } }));
    expect(mocks.audit).toHaveBeenCalledWith({ data: expect.objectContaining({
      adminId: "test-admin", metadata: {
        before: { prices: [99, 199, 299], enabled: true },
        after: { prices: [88.9, 188, 300], enabled: false },
      },
    }) });
    expect(mocks.invalidate).toHaveBeenCalledWith("site-settings");
  });
});
