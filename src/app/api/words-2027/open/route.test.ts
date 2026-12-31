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

const ndjson = "application/x-ndjson";

function openLetter(accept?: string) {
  return POST(new Request("https://local.test/api/words-2027/open", {
    method: "POST", headers: { "content-type": "application/json", ...(accept && { Accept: accept }) },
    body: JSON.stringify({ token: "a".repeat(64) }),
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

it.each([undefined, ndjson])("keeps unauthorized responses private JSON for Accept %s", async accept => {
  mocks.usage.mockResolvedValueOnce(null);
  mocks.readShared.mockResolvedValue({ usageId: "usage", orderId: "order", letter });
  const paid = {
    id: "order", userId: "owner", orderType: "software_download", toolId: "words",
    tool: { slug: "newyear-card" }, toolPriceSpecName: "单次生成分享链接", amount: "2.00",
    orderStatus: "activated", paidAt: new Date(), activatedAt: new Date(), refundRecords: [],
    paymentTransaction: { status: "paid", amount: "2.00", refundState: null, refundedAt: null },
  };
  mocks.order.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...paid, orderStatus: "refunded" })
    .mockResolvedValueOnce(paid);
  for (const response of [await openLetter(accept), await openLetter(accept), await openLetter(accept)]) {
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.has("X-Accel-Buffering")).toBe(false);
    expect(response.headers.has("X-Words-Music")).toBe(false);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
  const granted = await openLetter(accept);
  expect(granted.status).toBe(200);
  expect(granted.headers.get("content-type")).toContain(accept ?? "application/json");
  await granted.body?.cancel();
});

it("preserves the complete JSON fallback without an exact NDJSON opt-in", async () => {
  const response = await openLetter("application/x-ndjson, application/json");
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.has("X-Accel-Buffering")).toBe(false);
  expect(await response.json()).toEqual(letter);
});

it.each([
  { coverIndex: 14, first: [4, 13, 14], defer: true, song: { name: featured.name, src: "data:audio/mpeg;base64,SUQz" } },
  { coverIndex: 13, first: [4, 11, 13], defer: false, song: featured },
  { coverIndex: 4, first: [4, 11, 13], defer: false, song: { name: "Other", src: "/words-2027/music/other.mp3" } },
  { coverIndex: undefined, first: [0, 4, 13], defer: false, song: null },
])("streams the ticket for cover $coverIndex then only the missing media", async ({ coverIndex, first, song, defer }) => {
  const photos = [12, 7, 8, 10, 2, 9, 14, 13, 4, 5, 6, 3, 11, 1, 15].map(size =>
    "data:image/webp;base64," + "AAAA".repeat(size));
  const original = {
    ...letter, photos, song, ...(coverIndex === undefined ? {} : { coverIndex }),
    linesEn: ["Hello\nthere"], photoCaptions: photos.map((_, i) => "照片 " + i),
  };
  mocks.readShared.mockResolvedValue({ usageId: "usage", letter: original });
  const response = await openLetter(ndjson);
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/x-ndjson; charset=utf-8");
  expect(response.headers.get("X-Accel-Buffering")).toBe("no");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("X-Words-Music")).toBe(song === featured ? "featured" : null);

  const reader = response.body!.getReader();
  const readLine = async () => {
    const text = new TextDecoder().decode((await reader.read()).value);
    expect(text.split("\n")).toEqual([expect.any(String), ""]);
    return JSON.parse(text);
  };
  const ticket = await readLine();
  expect(ticket).toEqual({
    ...original, photos: photos.map((photo, i) => first.includes(i) ? photo : ""),
    song: defer ? null : song,
  });
  const rest = await readLine();
  expect(rest).toEqual({
    photos: photos.map((photo, i) => first.includes(i) ? "" : photo),
    song: defer ? song : null,
  });
  expect((await reader.read()).done).toBe(true);
  expect({
    ...ticket, photos: ticket.photos.map((photo: string, i: number) => photo || rest.photos[i]), song: ticket.song ?? rest.song,
  }).toEqual(original);
});

it("avoids serializing the remaining media if the reader cancels after the ticket", async () => {
  const song = { name: "Upload", src: "data:audio/mpeg;base64,SUQz", toJSON: vi.fn() };
  mocks.readShared.mockResolvedValue({ usageId: "usage", letter: { ...letter, song } });
  const reader = (await openLetter(ndjson)).body!.getReader();
  expect((await reader.read()).done).toBe(false);
  await reader.cancel();
  expect(song.toJSON).not.toHaveBeenCalled();
});
