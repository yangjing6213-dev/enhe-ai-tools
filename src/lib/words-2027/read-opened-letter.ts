import type { Letter } from "./letter";

export const letterStreamType = "application/x-ndjson";

export async function readOpenedLetter(response: Response, onTicket: (ticket: Letter) => void): Promise<Letter> {
  if (response.headers.get("Content-Type")?.split(";")[0] !== letterStreamType) return response.json();

  // A network chunk may split a Chinese character, or contain both records.
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let ticket: Letter | undefined;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const text = decoder.decode(value, { stream: true });
    const split = ticket ? -1 : text.indexOf("\n");
    if (split < 0) {
      parts.push(text);
      continue;
    }
    parts.push(text.slice(0, split));
    ticket = JSON.parse(parts.join("")) as Letter;
    parts.length = 0;
    parts.push(text.slice(split + 1));
    onTicket(ticket);
  }

  if (!ticket) throw new Error("Missing ticket");
  parts.push(decoder.decode());
  const rest = JSON.parse(parts.join("")) as Pick<Letter, "photos" | "song">;
  const photos = ticket.photos.map((src, i) => src || rest.photos[i]);
  if (photos.some(src => !src)) throw new Error("Incomplete album");
  return { ...ticket, photos, song: ticket.song ?? rest.song };
}
