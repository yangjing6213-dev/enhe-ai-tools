import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { expect, it } from "vitest";
import { defaultLines, featuredSong, type Letter } from "./letter";
import { shareInput, storedLetter, receiptFor, readShared, writeShared, findShare, readBody } from "./share";

it("checks and saves the selected cover independently of photo order", async () => {
  const photo = async (background: string) => "data:image/png;base64," + (await sharp({
    create: { width: 4, height: 4, channels: 3, background },
  }).png().toBuffer()).toString("base64");
  const photos = [...Array(14).fill(await photo("red")), await photo("blue")];
  const letter = { to: "小禾", from: "", lines: defaultLines, photos, song: null };
  const original = await storedLetter(shareInput.parse({ letter }).letter);
  expect(original.coverIndex).toBe(0);
  const selected = await storedLetter(shareInput.parse({ letter: { ...letter, coverIndex: 14 } }).letter);
  expect(selected.coverIndex).toBe(14);
  expect(selected.photos).toEqual(original.photos);
  expect(selected.photos[0]).not.toBe(selected.photos[14]);
  for (const coverIndex of [-1, 15, 1.2, "1", null]) {
    expect(shareInput.safeParse({ letter: { ...letter, coverIndex } }).success).toBe(false);
  }
});

it("keeps one private link per work without reusing a link for another account or another order", async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), "words-link-"));
  try {
    const receipt = receiptFor("one", "order", "abc");
    expect(receiptFor("two", "order", "abc")).not.toBe(receipt);
    expect(receiptFor("one", "other", "abc")).not.toBe(receipt);
    expect(receiptFor("one", undefined, "abc")).not.toBe(receiptFor("one", undefined, "def"));
    const photo = await sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).jpeg().toBuffer();
    const letter: Letter = { to: "小禾", from: "", lines: defaultLines, photos: Array(15).fill("data:image/jpeg;base64," + photo.toString("base64")), song: null };
    const clean = await storedLetter(letter);
    expect(clean.photos[0]).toMatch(/^data:image\/webp;base64,/);
    const saved = { letter: clean, usageId: "usage", orderId: "order" };
    const token = await writeShared(receipt, saved, base);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(await findShare(receipt, base)).toBe(token);
    expect(await readShared(token, base)).toEqual(saved);
    expect(await readShared("../foo", base)).toBeNull();
    expect(await readShared(token.slice(0, 32) + "0".repeat(32), base)).toBeNull();
    await expect(storedLetter({ ...letter, photos: Array(15).fill("data:image/jpeg;base64,QQ==") })).rejects.toThrow();
    await expect(storedLetter({ ...letter, song: { name: featuredSong, src: "data:audio/mpeg;base64,QQ==" } })).rejects.toThrow();
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

it("caps JSON even when the client omits the length", async () => {
  const req = new Request("https://example.org", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"a":"1234567"}' });
  expect(await readBody(req, 6)).toBeNull();
});
