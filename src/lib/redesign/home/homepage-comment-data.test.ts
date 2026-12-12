import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildHomepageAvatarSrc } from "@/lib/homepage-avatar";

const { findMany, findPurchases } = vi.hoisted(() => ({ findMany: vi.fn(), findPurchases: vi.fn() }));

vi.mock("@/lib/db", () => ({
  prisma: { comment: { findMany }, toolPurchase: { findMany: findPurchases } }
}));

import { getHomepageCommentCards } from "./homepage-comment-data";

describe("getHomepageCommentCards", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findPurchases.mockResolvedValue([{ userId: "user-1", toolId: "tool-1" }]);
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@127.0.0.1:5432/fixture");
    vi.stubEnv("ENHE_ADMIN_VISUAL_FIXTURE", "0");
  });

  it("reads only approved homepage-selected comments and selects display fields without account contacts", async () => {
    findMany.mockResolvedValue([
      {
        id: "comment-1",
        content: "A real selected comment.",
        tool: { id: "tool-1", name: "产品名称", englishName: "Product Name", creatorId: "creator-1" },
        user: { id: "user-1", nickname: "Mia", avatar: "/uploads/user-avatars/mia.png", role: "user", isTestData: false },
        rating: 4
      },
      {
        id: "self-review",
        tool: { name: "产品名称", creatorId: "creator-1" },
        user: { id: "creator-1", nickname: "Author", role: "admin", isTestData: false },
        content: "Notes from the author.",
        rating: 5
      },
      {
        id: "test-review",
        tool: { name: "产品名称", creatorId: "creator-1" },
        user: { id: "fixture", nickname: "Fixture", role: "user", isTestData: true },
        content: "Do not show this fixture.",
        rating: 5
      }
    ]);

    await expect(getHomepageCommentCards("en")).resolves.toEqual([
      {
        id: "comment-1",
        displayName: "Mia",
        productLabel: "Product Name",
        quote: "A real selected comment.",
        avatarSrc: buildHomepageAvatarSrc("user-1", "/uploads/user-avatars/mia.png"),
        avatarAlt: "Mia",
        stars: 4,
        sourceLabel: "Verified purchase"
      },
      expect.objectContaining({
        id: "self-review",
        sourceLabel: "Author's note"
      })
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: "approved", showOnHomepage: true,
        tool: { status: "published" }, user: { isTestData: false }
      },
      select: expect.objectContaining({
        user: { select: { id: true, nickname: true, avatar: true, role: true, isTestData: true } }
      }),
      take: 5
    }));
    expect((await getHomepageCommentCards("en"))[1]).not.toHaveProperty("stars");
    expect(findPurchases).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [{ userId: "user-1", toolId: "tool-1" }],
        order: expect.objectContaining({
          isTestData: false,
          refundRecords: { none: { status: "completed" } }
        })
      })
    }));
  });

  it("uses the empty list when the database is not configured", async () => {
    vi.stubEnv("DATABASE_URL", "");

    await expect(getHomepageCommentCards("zh")).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
