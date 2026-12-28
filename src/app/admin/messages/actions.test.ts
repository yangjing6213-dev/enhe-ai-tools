import { beforeEach, describe, expect, it, vi } from "vitest";
import { markAllTransactionsReadAction, markTransactionReadAction } from "./actions";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), update: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/db", () => ({ prisma: { notification: { updateMany: mocks.update } } }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

const unread = { userId: "admin-1", type: { startsWith: "admin_transaction_" }, readAt: null };
const through = "2026-12-18T11:00:00.000Z";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.update.mockResolvedValue({ count: 1 });
});

describe("administrator transaction read receipts", () => {
  it("marks one unread transaction owned by the signed-in administrator and refreshes both inboxes", async () => {
    const form = new FormData();
    form.set("id", "transaction-1");
    form.set("userId", "another-admin");
    form.set("type", "creator_message");
    await markTransactionReadAction(form);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { ...unread, id: "transaction-1" }, data: { readAt: expect.any(Date) },
    });
    for (const path of ["/admin/messages", "/admin/messages/transactions", "/user", "/en/user"]) {
      expect(mocks.revalidate).toHaveBeenCalledWith(path);
    }
  });

  it("keeps transactions received after the displayed snapshot unread", async () => {
    const form = new FormData();
    form.set("through", through);
    await markAllTransactionsReadAction(form);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { ...unread, createdAt: { lte: new Date(through) } }, data: { readAt: expect.any(Date) },
    });
  });

  it.each([markTransactionReadAction, markAllTransactionsReadAction])("requires an administrator before writing", async (action) => {
    mocks.admin.mockRejectedValue(new Error("denied"));
    const form = new FormData();
    form.set("id", "transaction-1");
    form.set("through", through);
    await expect(action(form)).rejects.toThrow("denied");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("never turns empty or malformed input into an unbounded update", async () => {
    const form = new FormData();
    form.set("id", "   ");
    form.set("through", "invalid");
    await expect(markTransactionReadAction(form)).rejects.toThrow();
    await expect(markAllTransactionsReadAction(form)).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
