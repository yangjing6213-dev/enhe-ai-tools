import { describe, expect, it } from "vitest";
import { getNotificationHistoryWhere } from "./notification-history";

describe("notification history query", () => {
  it("contains only read messages beyond the three newest messages", () => {
    expect(getNotificationHistoryWhere({ id: "user-1", role: "user" }, ["newest-1", "newest-2", "newest-3"])).toEqual({
      userId: "user-1",
      NOT: { type: { startsWith: "admin_transaction_" } },
      readAt: { not: null },
      id: { notIn: ["newest-1", "newest-2", "newest-3"] }
    });
  });

  it("still excludes unread messages when there are no recent ids", () => {
    expect(getNotificationHistoryWhere({ id: "user-1", role: "user" }, [])).toEqual({
      userId: "user-1",
      NOT: { type: { startsWith: "admin_transaction_" } },
      readAt: { not: null }
    });
  });

  it("includes an admin's own transaction messages only while the account is an admin", () => {
    expect(getNotificationHistoryWhere({ id: "user-1", role: "admin" }, [])).toEqual({
      userId: "user-1",
      readAt: { not: null }
    });
  });
});
