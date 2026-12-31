import type { Letter } from "@/lib/words-2027/letter";

export function streamLetter(letter: Letter, init?: HeadersInit): Response {
  const headers = new Headers(init);
  headers.set("Content-Type", "application/x-ndjson; charset=utf-8");
  headers.set("X-Accel-Buffering", "no");

  const cover = letter.coverIndex ?? 0;
  // Stored WebP data URLs are ASCII, so string length measures their transfer size.
  const smallest = Array.from(letter.photos.keys())
    .filter(i => i !== cover && letter.photos[i])
    .sort((a, b) => letter.photos[a].length - letter.photos[b].length)
    .slice(0, 2);
  const first = new Set([cover, ...smallest]);
  const embedded = letter.song?.src.startsWith("data:") ? letter.song : null;
  const encoder = new TextEncoder();
  let ticket = true;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const photos = letter.photos.map((photo, i) => first.has(i) === ticket ? photo : "");
      const part = ticket
        ? { ...letter, photos, song: embedded ? null : letter.song }
        : { photos, song: embedded };
      controller.enqueue(encoder.encode(JSON.stringify(part) + "\n"));
      if (!ticket) controller.close();
      ticket = false;
    },
  }, { highWaterMark: 0 }); // Wait for the next read before serializing the remaining media.
  return new Response(stream, { headers });
}
