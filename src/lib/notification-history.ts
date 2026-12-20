import type { Prisma, User } from "@prisma/client";

type Recipient = Pick<User, "id" | "role">;

export function getNotificationInboxWhere(user: Recipient): Prisma.NotificationWhereInput {
  return {
    userId: user.id,
    // Check the current role so a former admin cannot read old transaction notices.
    ...(user.role === "admin" ? {} : { NOT: { type: { startsWith: "admin_transaction_" } } }),
  };
}

export function getNotificationHistoryWhere(user: Recipient, newestIds: string[]): Prisma.NotificationWhereInput {
  return {
    ...getNotificationInboxWhere(user),
    readAt: { not: null },
    ...(newestIds.length ? { id: { notIn: newestIds } } : {}),
  };
}
