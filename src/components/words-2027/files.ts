import { acceptsAudioHeader, maxPhotoLength, maxSongNameLength, type Letter, type Song } from "@/lib/words-2027/letter";

// Decode sequentially so a batch of phone originals never occupies memory at full size.
export async function photoSource(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 25 * 1024 * 1024) {
    throw new Error("请使用 25 MB 以内的 JPG、PNG 或 WebP 照片。");
  }
  const url = URL.createObjectURL(file);
  let encoded: string;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1280 / Math.max(image.naturalWidth, image.naturalHeight), 1);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.fillStyle = "#fff5df";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    encoded = canvas.toDataURL("image/jpeg", 0.84);
    if (!encoded.startsWith("data:image/jpeg")) throw new Error();
  } catch {
    throw new Error("有照片无法读取，请换一张再试。");
  } finally {
    URL.revokeObjectURL(url);
  }
  if (encoded.length > maxPhotoLength) throw new Error("单张照片处理后超过 4 MB，请换张小图。");
  return encoded;
}

export async function readSong(file: Blob, name: string): Promise<Song> {
  // Phones may use legacy MIME types or leave them empty. Still verify playback below.
  const types: Record<string, string> = {
    "audio/mp3": "audio/mpeg", "audio/x-mp3": "audio/mpeg", "audio/m4a": "audio/mp4", "audio/x-m4a": "audio/mp4",
    mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav",
  };
  const type = file.type && file.type !== "application/octet-stream" ? file.type : name.split(".").pop()?.toLowerCase() ?? "";
  if (Object.hasOwn(types, type)) file = file.slice(0, file.size, types[type]);
  if (file.size > 12 * 1024 * 1024 || !file.size || !/^audio\/(mpeg|mp4|ogg|wav|x-wav)$/.test(file.type)) {
    throw new Error("请选择 12 MB 以内的 MP3、M4A、OGG 或 WAV 音乐。");
  }
  if (!name || name.length > maxSongNameLength) throw new Error("请将音乐文件名改为 1 到 320 个字。");
  if (!acceptsAudioHeader(file.type, new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error("音乐内容与文件格式不符，请重新选择。");
  }
  const audio = new Audio();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      audio.onloadedmetadata = () => resolve();
      audio.onerror = () => reject(new Error("这首音乐无法播放，请换一个文件。"));
      audio.preload = "metadata";
      audio.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name, src: String(reader.result) });
    reader.onerror = () => reject(new Error("读取音乐失败，请重新选择。"));
    reader.readAsDataURL(file);
  });
}

// Persist the exact bytes across login and payment redirects. Keep orders separate
// so a second tab or a second purchase never overwrites a previously paid letter.
type LocalDraft = Letter & { editorView?: { page: number; method: string; preset?: string; url: string } };
export async function draft(key: string, value?: LocalDraft | null) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("enhe-words-2027", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("letters");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<LocalDraft | undefined>((resolve, reject) => {
      const tx = db.transaction("letters", value === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("letters");
      if (value === null) store.delete(key);
      else if (value) store.put(value, key);
      const read = store.get(key);
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
