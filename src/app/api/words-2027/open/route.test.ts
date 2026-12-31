import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ readShared: vi.fn(), usage: vi.fn(), order: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: {
  toolUsageLog: { findUnique: mocks.usage }, order: { findFirst: mocks.order },
} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/membership", () => ({}));
vi.mock("@/lib/words-2027/share", () => ({
  readBody: (request: Request) => request.json(), readShared: mocks.readShared,
}));

const featured = { name: "Shade - Josh Woodward", src: "/words-2027/music/Shade%20-%20Josh%20Woodward.mp3" };
const letter = { to: "小禾", from: "好友", lines: ["你好"], photos: ["photo"], song: featured };

function openLetter() {
  return POST(new Request("https://local.test/api/words-2027/open", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: "a".repeat(64) }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.usage.mockResolvedValue({ userId: "owner" });
  mocks.readShared.mockResolvedValue({ usageId: "usage", letter });
});

it("marks the exact featured recording only after granting access and preserves the private letter JSON", async () => {
  const response = await openLetter();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual(letter);
  expect(response.headers.get("X-Words-Music")).toBe("featured");
});

it.each([
  null,
  { ...featured, src: "data:audio/mpeg;base64,SUQz" },
  { ...featured, src: featured.src + "?other=1" },
])("omits the music marker for a silent letter or a different source (%j)", async song => {
  const other = { ...letter, song };
  mocks.readShared.mockResolvedValue({ usageId: "usage", letter: other });
  const response = await openLetter();
  expect(response.status).toBe(200);
  expect(response.headers.has("X-Words-Music")).toBe(false);
  expect(await response.json()).toEqual(other);
});

it("does not disclose the recording when usage or paid order access is missing", async () => {
  mocks.usage.mockResolvedValueOnce(null);
  mocks.readShared.mockResolvedValue({ usageId: "usage", orderId: "order", letter });
  mocks.order.mockResolvedValue(null);
  for (const response of [await openLetter(), await openLetter()]) {
    expect(response.status).toBe(404);
    expect(response.headers.has("X-Words-Music")).toBe(false);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
});
