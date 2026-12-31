import { expect, it, vi } from "vitest";
import { featuredTrack, type Letter } from "./letter";
import { readOpenedLetter } from "./read-opened-letter";

const photos = Array.from({ length: 15 }, (_, i) => "photo " + i);
const letter: Letter = {
  to: "小禾", from: "知夏", lines: Array(10).fill("海边见"), coverIndex: 6, photos, song: featuredTrack,
};
const ticket = { ...letter, photos: photos.map((src, i) => [1, 2, 6].includes(i) ? src : "") };
const rest = { photos: photos.map((src, i) => ticket.photos[i] ? "" : src), song: null };
const headers = { "Content-Type": "application/x-ndjson; charset=utf-8" };
const bytes = (data: unknown) => new TextEncoder().encode(JSON.stringify(data) + "\n");

it("opens the selected ticket before the other photos arrive and preserves the playing song", async () => {
  let send!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(controller) { send = controller; } });
  const first = vi.fn();
  const result = readOpenedLetter(new Response(stream, { headers }), first);
  for (const byte of bytes(ticket)) send.enqueue(Uint8Array.of(byte));
  await vi.waitFor(() => expect(first).toHaveBeenCalledWith(ticket));
  send.enqueue(bytes(rest));
  send.close();
  const full = await result;
  expect(full).toEqual(letter);
  expect(full.song).toBe(first.mock.calls[0][0].song);
});

it("handles coalesced records, custom audio and a legacy JSON response", async () => {
  const first = vi.fn();
  const song = { name: "自选音乐", src: "data:audio/mpeg;base64,SUQz" };
  const data = new Blob([bytes({ ...ticket, song: null }), bytes({ ...rest, song })]);
  expect(await readOpenedLetter(new Response(data, { headers }), first)).toEqual({ ...letter, song });
  expect(await readOpenedLetter(Response.json(letter), first)).toEqual(letter);
  expect(first).toHaveBeenCalledTimes(1);
});

it("rejects a broken stream instead of opening an incomplete album", async () => {
  await expect(readOpenedLetter(new Response(bytes(ticket), { headers }), vi.fn())).rejects.toThrow();
  const partial = new Blob([bytes(ticket), bytes({ ...rest, photos: [] })]);
  await expect(readOpenedLetter(new Response(partial, { headers }), vi.fn())).rejects.toThrow();
});
