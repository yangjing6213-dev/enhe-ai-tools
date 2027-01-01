"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download, Expand, ExternalLink, Film, Images, Link2, LockKeyhole, MessageCircleHeart, Music2, Plus, RotateCcw, X } from "lucide-react";
import {
  demoPhotos, defaultLines, defaultLinesEn, fingerprint, maxLineEnLength, maxPhotoCaptionEnLength,
  maxPhotoCaptionLength, maxShareBytes, validateLetter, type Letter, type Song,
} from "@/lib/words-2027/letter";
import { localeCookieMaxAge, localeCookieName } from "@/lib/locale-routing";
import { wordsOrderPath, wordsPath, wordsPrice, wordsTitleZh } from "@/lib/words-2027/product";
import { editorMessage } from "./editor-copy";
import { draft, photoSource, readSong } from "./files";
import { LetterScene } from "./scene";
import styles from "./editor.module.css";

const tabs = [
  { label: "照片", en: "Photos", icon: Images },
  { label: "想说的话", en: "Messages", icon: MessageCircleHeart },
  { label: "配乐", en: "Music", icon: Music2 },
];
const emptyLetter: Letter = { to: "", from: "", lines: defaultLines, photos: [], song: null };
const tempKey = "words-2027-return";

function login(path: string, english: boolean) {
  const prefix = english ? "/en" : "";
  location.assign(prefix + "/login?returnTo=" + encodeURIComponent(prefix + path));
}

async function request(endpoint: string, body?: object) {
  const response = await fetch("/api/words-2027/" + endpoint, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : { cache: "no-store" });
  if (!response.ok && response.status !== 401) {
    const info = await response.json().catch(() => null);
    throw new Error(info?.error || "暂时无法处理，请稍后重试，勿重复付款。");
  }
  return response;
}

function shareUrl(value: unknown) {
  if (typeof value !== "string" || !/^https?:\/\//.test(value)) throw new Error("没有收到分享链接，请重试。");
  return new URL(value).href;
}

function localizedLink(url: string, english: boolean) {
  if (!english) return url;
  const link = new URL(url);
  link.searchParams.set("lang", "en");
  return link.href;
}

function WritingLanguage({ label, english, selected, onChange }: {
  label: string; english: boolean; selected: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <div className={styles.language}>
      <button type="button" aria-label={(english ? "Edit original " : "填写原文") + label} aria-pressed={!selected}
        onClick={() => onChange(false)}>{english ? "Original" : "原文"}</button>
      <button type="button" aria-label={(english ? "Edit English " : "填写英文") + label} aria-pressed={selected}
        onClick={() => onChange(true)}>{english ? "English" : "英文"}</button>
    </div>
  );
}

function ShareResult({ url, english }: { url: string; english: boolean }) {
  const qrLabel = english ? "Share QR code" : "作品分享二维码";
  const field = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [png, setPng] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    // Keep the full link (including its private fragment) on this device.
    if (canvas.current) setPng(canvas.current.toDataURL("image/png"));
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(english ? "Link copied. It’s ready to share." : "链接已复制，可以发给 TA 了。");
    } catch {
      field.current?.select();
      setFeedback(english ? "Long-press or right-click the link above to copy it." : "请长按或右键复制上方链接。");
    }
  }
  return (
    <section className={`${styles.panel} ${styles.result}`}>
      <h2>{english ? "Your letter is ready" : "作品已生成"}</h2>
      <figure className={styles.qr}>
        <QRCodeCanvas ref={canvas} value={url} size={636} level="M" marginSize={4}
          style={{ width: "100%", height: "auto" }} hidden={Boolean(png)} aria-label={qrLabel} />
        {png && <Image src={png} alt={qrLabel} width={212} height={212} unoptimized />}
        <figcaption>{english ? "Scan to open your letter or press and hold to save the QR code." : "扫码打开作品，也可以长按保存二维码"}</figcaption>
      </figure>
      <input ref={field} aria-label={english ? "Share link" : "分享链接"} readOnly value={url} onFocus={e => e.target.select()}/>
      <div className={styles.shareActions}>
        <button className={styles.primary} onClick={copy}><Copy size={17}/>{english ? "Copy link" : "复制链接"}</button>
        {png && <a href={png} download="ENHE-photo-letter.png"><Download size={17}/>{english ? "Save QR code" : "保存二维码"}</a>}
      </div>
      <p role="status">{feedback || (english ? "Anyone with the link or QR code can view your letter. Only share it with people you trust." : "链接和二维码都能打开作品，请只发给信任的人。")}</p>
      <div>
        <a href={url} target="_blank" rel="noopener noreferrer">{english ? "Open letter" : "打开作品"}<ExternalLink size={15}/></a>
        <a href={english ? "/en" + wordsPath : wordsPath}>{english ? "Create another" : "另做一份"}</a>
      </div>
    </section>
  );
}

export function LetterEditor({ owner, songs, orderId, resume, freeAccess, english = false }: {
  owner?: string; songs: Song[]; orderId?: string; resume: boolean; freeAccess: boolean; english?: boolean;
}) {
  const [letter, setLetter] = useState<Letter>(emptyLetter);
  // Stream the preset in previews. Freeze its bytes before checkout or sharing.
  const [preset, setPreset] = useState<Song | null>(orderId || resume ? null : songs[0] ?? null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(orderId ? "正在查询分享链接…" : resume ? "正在读取本机草稿…" : "");
  const [notice, setNotice] = useState("");
  const [method, setMethod] = useState("alipay");
  const [version, setVersion] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [url, setUrl] = useState("");
  const [choosingCover, setChoosingCover] = useState(false);
  const [englishCaptions, setEnglishCaptions] = useState(english);
  const [englishLines, setEnglishLines] = useState(english);
  const photoCaptions = letter.photoCaptions ?? letter.photos.map(() => "");
  const photoCaptionsEn = letter.photoCaptionsEn ?? letter.photos.map(() => "");
  const captions = englishCaptions ? photoCaptionsEn : photoCaptions;
  const captionLimit = englishCaptions ? maxPhotoCaptionEnLength : maxPhotoCaptionLength;
  const lines = englishLines ? letter.linesEn ?? letter.lines.map(() => "") : letter.lines;
  const coverIndex = letter.coverIndex ?? 0;
  const dialog = useRef<HTMLDialogElement>(null);
  const photosInput = useRef<HTMLInputElement>(null);
  const songInput = useRef<HTMLInputElement>(null);
  const settings = useRef({ volume: 55, paused: false });
  const replaceIndex = useRef<number | null>(null);
  const orderKey = "order/" + owner + "/" + orderId;
  const locked = Boolean(orderId);
  const status = editorMessage(busy || notice, english);
  const photoHint = !letter.photos.length
    ? (english ? "Add optional captions and choose a photo for the ticket. The first photo is selected by default." : "上传后可为照片配文，任选一张印在放映票上，默认使用第一张。")
    : choosingCover
      ? (english ? "Choose a ticket photo. The album order stays the same." : "点选一张照片作为票面，相册顺序不变。")
      : english
        ? `Optional, up to ${captionLimit} characters each. ${englishCaptions ? "Blank captions use the original text. " : ""}Tap a photo to replace it or × to remove it.`
        : `每张最多 ${captionLimit} 字，${englishCaptions ? "英文留空沿用原文" : "留空不显示"}。点照片替换，点 × 移除。`;
  const messageHint = englishLines
    ? (english ? `Optional, up to ${maxLineEnLength} characters each. Blank lines use your original text or the English sample if you kept the default.` : `英文选填，每句最多 ${maxLineEnLength} 字。留空沿用原文，示例句自动使用英文译文。`)
    : (english ? "Write all 10 messages in order, up to 36 characters each." : "按顺序播放，每句最多 36 字。");
  const generateLabel = locked ? (english ? "Create share link" : "生成分享链接")
    : !owner ? (english ? "Sign in to create a link" : "登录后生成分享链接")
    : freeAccess ? (english ? "Create free link" : "免费生成分享链接")
    : (english ? `Pay ¥${wordsPrice} to create link` : `支付 ${wordsPrice} 元生成分享链接`);

  useEffect(() => {
    if (!resume && !orderId) return;
    let active = true;
    async function restore() {
      if (orderId && !owner) {
        setNotice("请先登录付款时使用的账号。");
        return;
      }
      // A generated work can be recovered without this browser's original draft.
      if (orderId) {
        const response = await request("share?orderId=" + encodeURIComponent(orderId));
        if (!active) return;
        if (response.status === 401) return login(wordsOrderPath(orderId), english);
        const result = await response.json();
        if (!active) return;
        if (result.url) {
          setUrl(shareUrl(result.url));
          return;
        }
      }
      const key = orderId ? orderKey : sessionStorage.getItem(tempKey);
      const saved = key && await draft(key);
      if (!active) return;
      if (saved) {
        const { editorView, ...content } = saved;
        if (!orderId && editorView) {
          setPage(editorView.page);
          setMethod(editorView.method);
          setPreset(songs.find(item => item.src === editorView.preset) ?? null);
          if (editorView.url) setUrl(shareUrl(editorView.url));
        }
        setLetter(content);
        setNotice(orderId ? "已恢复订单草稿，点击生成时会核对付款状态。" : "草稿已恢复，请核对内容。");
      } else {
        setNotice("本机未找到草稿。请回到制作时的浏览器，勿重复付款。");
      }
    }
    restore().catch(error => {
      if (active) setNotice(error instanceof DOMException ? "无法读取本机草稿，请允许浏览器存储。" : "无法查询分享链接，请刷新重试，勿重复付款。");
    }).finally(() => { if (active) setBusy(""); });
    return () => { active = false; };
  }, [orderId, orderKey, owner, resume, english, songs]);

  // The site language links reload the whole document. Keep in-progress work
  // in this tab's local draft, never in the URL or a translation service.
  useEffect(() => {
    if (orderId) return;
    async function switchLanguage(event: MouseEvent) {
      if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(".enhe-language-toggle a");
      if (!link || link.origin !== location.origin || ![wordsPath, "/en" + wordsPath].includes(link.pathname)) return;
      if (link.pathname !== location.pathname && !busy && letter === emptyLetter && preset === (songs[0] ?? null) && page === 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (busy || link.pathname === location.pathname) return;
      try {
        setBusy("正在保存本机草稿…");
        const key = sessionStorage.getItem(tempKey) || "login/" + crypto.randomUUID();
        const editorView = { page, method, preset: preset?.src, url };
        await draft(key, { ...(url ? emptyLetter : letter), editorView });
        sessionStorage.setItem(tempKey, key);
        const target = new URL(link.href);
        target.searchParams.set("resume", "1");
        document.cookie = `${localeCookieName}=${english ? "zh" : "en"}; path=/; max-age=${localeCookieMaxAge}; samesite=lax`;
        location.assign(target.href);
      } catch {
        setBusy("");
        setNotice("浏览器无法保存草稿，已保留当前页面。");
      }
    }
    document.addEventListener("click", switchLanguage, true);
    return () => document.removeEventListener("click", switchLanguage, true);
  }, [orderId, busy, english, letter, method, page, preset, songs, url]);

  function change(changes: Partial<Letter>) {
    setLetter(prev => ({ ...prev, ...changes }));
    setNotice("");
  }

  function removePhoto(index: number) {
    const photos = letter.photos.filter((_, i) => i !== index);
    const nextCover = index === coverIndex ? 0 : coverIndex - Number(index < coverIndex);
    change({
      photos, coverIndex: nextCover,
      photoCaptions: photoCaptions.filter((_, i) => i !== index),
      photoCaptionsEn: photoCaptionsEn.filter((_, i) => i !== index),
    });
  }

  function selectPhoto(index: number) {
    if (!choosingCover) return pick(index);
    change({ coverIndex: index });
    setChoosingCover(false);
  }

  async function processFiles(files: FileList | null) {
    const selected = Array.from(files ?? []);
    if (!selected.length) return;
    const index = replaceIndex.current;
    if (index === null && selected.length + letter.photos.length > 15) {
      setNotice("最多 15 张照片，还能选择 " + (15 - letter.photos.length) + " 张。");
      return;
    }
    const next = [...letter.photos];
    const nextCaptions = [...photoCaptions];
    const nextCaptionsEn = [...photoCaptionsEn];
    try {
      for (const [i, file] of selected.entries()) {
        setBusy("正在处理照片 " + (i + 1) + " / " + selected.length);
        const target = index ?? next.length;
        next[target] = await photoSource(file);
        nextCaptions[target] = "";
        nextCaptionsEn[target] = "";
      }
      change({ photos: next, photoCaptions: nextCaptions, photoCaptionsEn: nextCaptionsEn });
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(""); }
  }

  async function chooseSong(file: File | Song | null) {
    if (!(file instanceof File)) {
      settings.current.paused = false;
      setPreset(file);
      change({ song: null });
      return;
    }
    setBusy("正在读取音乐…");
    try {
      const song = await readSong(file, file.name);
      settings.current.paused = false;
      setPreset(null);
      change({ song });
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(""); }
  }

  async function generate() {
    if (busy) return;
    if (orderId && !owner) return login(wordsOrderPath(orderId), english);
    const invalid = validateLetter(letter);
    if (invalid) {
      setNotice(orderId ? "本机没有完整的订单草稿，请使用制作时的浏览器。" : invalid);
      setPage(invalid.includes("10") ? 1 : 0);
      return;
    }
    setBusy("正在核对作品…");
    setNotice("");
    try {
      let work = letter;
      if (preset) {
        const response = await fetch(preset.src);
        if (!response.ok) throw new Error("默认配乐加载失败，请重试或在「配乐」中上传音乐。");
        const blob = await response.blob();
        work = { ...letter, song: await readSong(blob.slice(0, blob.size, "audio/mpeg"), preset.name) };
      }
      // Check the full JSON, including base64 and room for the future order ID, before checkout.
      if (new Blob([JSON.stringify({ letter: work, orderId: orderId || "x".repeat(128) })]).size > maxShareBytes) {
        throw new Error("作品超过 40 MB，请换用较小的照片或音乐后再试。");
      }
      async function saveBeforeRedirect() {
        const key = sessionStorage.getItem(tempKey) || "login/" + crypto.randomUUID();
        const digest = await fingerprint(work);
        const saved = await draft(key, work);
        if (!saved || await fingerprint(saved) !== digest) throw new Error("草稿未完整保存，请检查本机空间。");
        sessionStorage.setItem(tempKey, key);
        return { key, digest };
      }
      if (!orderId && (!owner || !freeAccess)) {
        const { key, digest } = await saveBeforeRedirect();
        if (!owner) return login(wordsPath + "?resume=1", english);
        const response = await request("checkout", { digest, paymentMethod: method });
        if (response.status === 401) return login(wordsPath + "?resume=1", english);
        const order = await response.json();
        if (order.free !== true) {
          if (!order.orderId || !order.url) throw new Error("未收到订单信息，请重试，勿重复付款。");
          await draft("order/" + owner + "/" + order.orderId, work);
          await draft(key, null);
          sessionStorage.removeItem(tempKey);
          location.assign(order.url);
          return;
        }
      }
      setBusy("正在上传作品并生成分享链接…");
      const response = await request("share", { letter: work, orderId });
      if (response.status === 401) {
        if (orderId) return login(wordsOrderPath(orderId), english);
        await saveBeforeRedirect();
        return login(wordsPath + "?resume=1", english);
      }
      setUrl(shareUrl((await response.json()).url));
      if (!orderId && (resume || !freeAccess)) {
        const key = sessionStorage.getItem(tempKey);
        if (key) await draft(key, null);
        sessionStorage.removeItem(tempKey);
      }
    } catch (error) {
      setNotice(error instanceof DOMException ? "浏览器未能保存草稿，请检查权限和可用空间。" : (error as Error).message);
    } finally { setBusy(""); }
  }

  function pick(index: number | null) {
    replaceIndex.current = index;
    const input = photosInput.current!;
    input.multiple = index === null;
    input.click();
  }

  const preview: Letter = {
    coverIndex,
    to: letter.to.trim() || (english ? "Alex" : "小禾"), from: letter.from.trim(),
    lines: letter.lines.map((line, i) => line.trim() || defaultLines[i]),
    linesEn: letter.linesEn,
    photoCaptions: demoPhotos.map((_, i) => photoCaptions[i]?.trim() ?? ""),
    photoCaptionsEn: demoPhotos.map((_, i) => photoCaptionsEn[i]?.trim() ?? ""),
    photos: [...letter.photos, ...demoPhotos.slice(letter.photos.length)], song: preset ?? letter.song,
  };

  const heading = <header className={styles.heading}>
    <h1><em>{english ? "Just" : "我特别想"}</em>{english ? " for You" : "对你说"}</h1>
    <p>{english ? "Tuck the words you really want to say inside this movie ticket." : "把你特别想对 TA 说的话，藏在这张电影票里。"}</p>
  </header>;
  const lang = english ? "en" : "zh-CN";
  if (url) return <div className={styles.editor} lang={lang}>
    {heading}<ShareResult key={lang} url={localizedLink(url, english)} english={english}/>
  </div>;
  if (orderId && !letter.photos.length) return (
    <div className={styles.editor} lang={lang}>
      {heading}
      <section className={`${styles.panel} ${styles.result}`}>
        <p role="status">{status}</p>
        {!busy && (!owner
          ? <button className={styles.primary} onClick={() => login(wordsOrderPath(orderId), english)}>{english ? "Sign in to view order" : "登录后查看订单"}</button>
          : <button className={styles.primary} onClick={() => location.reload()}>{english ? "Check again" : "重新查询"}</button>)}
      </section>
    </div>
  );

  return (
    <div className={styles.editor} lang={lang}>
      {heading}
      <div className={styles.workspace}>
        <div className={styles.viewer}>
          <div className={styles.stage}>
            {!expanded && <LetterScene key={version} letter={preview} settings={settings} english={english}/>}
          </div>
          <div className={styles.toolbar}>
            <span><Film size={16}/>{letter.photos.length < 15 ? (english ? "Samples" : "含示例照片") : (english ? "Preview" : "作品预览")}</span>
            <button onClick={() => setVersion(v => v + 1)}><RotateCcw size={16}/>{english ? "Replay" : "重播"}</button>
            <button onClick={() => { setExpanded(true); dialog.current?.showModal(); }}><Expand size={16}/>{english ? "Full screen" : "全屏预览"}</button>
          </div>
          <p className={styles.hint}><LockKeyhole size={15}/>{english
            ? "Preview for free on this device. Your photos, messages and music are uploaded only when you create a link. Anyone with the link or QR code can view your letter. Share it only with people you trust."
            : "免费预览只在本机进行，生成链接时才会上传照片、留言和音乐。生成后可复制链接或保存二维码，请只分享给信任的人。"}</p>
        </div>

        <div className={styles.panel}>
          <div className={styles.tabs}>
            {tabs.map(({ icon: Icon, label, en }, i) => (
              <button type="button" key={label} aria-pressed={page === i} onClick={() => { setChoosingCover(false); setPage(i); }}>
                <Icon size={17}/>{english ? en : label}
              </button>
            ))}
          </div>
          <fieldset className={styles.fields} disabled={Boolean(busy) || (locked && page === 2)}>
            {page === 0 && <>
              <div className={styles.pair}>
                <label>{english ? "To" : "送给谁"}<input disabled={locked} value={letter.to} onChange={e => change({ to: e.target.value })} placeholder={english ? "e.g. Alex" : "例如 小禾"} maxLength={12}/></label>
                <label>{english ? "From" : "你的署名"}<input disabled={locked} value={letter.from} onChange={e => change({ from: e.target.value })} placeholder={english ? "Optional" : "选填"} maxLength={12}/></label>
              </div>
              <div className={styles.subheading}><b>{english ? "Our photos" : "我们的照片"}</b><span>{letter.photos.length} / 15</span></div>
              <input type="file" ref={photosInput} hidden multiple disabled={locked} accept="image/jpeg,image/png,image/webp"
                onChange={e => { void processFiles(e.target.files); e.target.value = ""; }}/>
              {!letter.photos.length ? (
                <button className={styles.drop} onClick={() => pick(null)} onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); if (!locked && !busy) { replaceIndex.current = null; void processFiles(e.dataTransfer.files); } }}>
                  <Images size={32} strokeWidth={1.6}/>
                  <b>{english ? "Choose 15 photos" : "选择 15 张照片"}</b>
                  <span>{english ? "Add or drop JPG, PNG or WebP photos in batches." : "可分批添加或拖入，支持 JPG、PNG、WebP"}</span>
                </button>
              ) : (
                <>
                  <div className={styles.cover}>
                    <b>{english ? "Ticket photo" : "放映票照片"}</b>
                    <span aria-live="polite">{english ? "#" + (coverIndex + 1) : `第 ${coverIndex + 1} 张`}</span>
                    {!locked && <button type="button" onClick={() => setChoosingCover(!choosingCover)}>
                      {choosingCover ? (english ? "Cancel" : "取消选择") : (english ? "Choose photo" : "选择票面照片")}
                    </button>}
                  </div>
                  {!choosingCover && <div className={styles.subheading}>
                    <b>{english ? "Captions" : <>照片配文<span>（选填）</span></>}</b>
                    <WritingLanguage label={english ? "captions" : "配文"} english={english} selected={englishCaptions} onChange={setEnglishCaptions}/>
                  </div>}
                  <div className={choosingCover ? styles.tiles : styles.captions}>
                    {letter.photos.map((src, index) => <div key={index}>
                      <button className={styles.thumbnail} disabled={locked} style={{ backgroundImage: 'url("' + src + '")' }}
                        aria-label={choosingCover
                          ? (english ? `Use photo ${index + 1} on the ticket` : `将第 ${index + 1} 张设为票面`)
                          : (english ? "Replace photo " : "替换照片 ") + (index + 1)}
                        aria-pressed={choosingCover ? index === coverIndex : undefined}
                        onClick={() => selectPhoto(index)}>
                        {index === coverIndex && <span className={styles.coverBadge}>{english ? "Ticket" : "票面"}</span>}
                      </button>
                      {!choosingCover && <input disabled={locked}
                        aria-label={english ? (englishCaptions ? "English caption " : "Original caption ") + (index + 1)
                          : "第 " + (index + 1) + " 张照片的" + (englishCaptions ? "英文配文" : "配文")}
                        value={captions[index]} maxLength={captionLimit}
                        placeholder={(englishCaptions && photoCaptions[index].trim()) || (english ? "Caption " + (index + 1) : `第 ${index + 1} 张配文`)}
                        onChange={e => change({
                          [englishCaptions ? "photoCaptionsEn" : "photoCaptions"]: captions.map((item, i) => i === index ? e.target.value : item),
                        })}/>}
                      {!locked && !choosingCover && <button className={styles.remove} aria-label={(english ? "Remove photo " : "移除照片 ") + (index + 1)} onClick={() => removePhoto(index)}><X size={17}/></button>}
                    </div>)}
                  </div>
                  {!locked && !choosingCover && letter.photos.length < 15 && <button className={styles.add} onClick={() => pick(null)}>
                    <Plus size={17}/>{english ? "Add more photos" : "继续添加照片"}
                  </button>}
                </>
              )}
              {!locked && <p>{photoHint}</p>}
            </>}
            {page === 1 && <>
              <div className={styles.subheading}>
                <b>{english ? "Messages" : "想说的话"}</b>
                <WritingLanguage label={english ? "messages" : "留言"} english={english} selected={englishLines} onChange={setEnglishLines}/>
              </div>
              <p>{messageHint}</p>
              <div className={styles.lines}>
                {lines.map((line, i) => <label key={i}>
                  {String(i + 1).padStart(2, "0")}
                  <input disabled={locked} aria-label={english ? (englishLines ? "English message " : "Original message ") + (i + 1)
                    : "第 " + (i + 1) + (englishLines ? " 句英文留言" : " 句想说的话")}
                    value={line} maxLength={englishLines ? maxLineEnLength : 36}
                    placeholder={!englishLines ? (english ? "Message " + (i + 1) : defaultLines[i])
                      : preview.lines[i] === defaultLines[i] ? defaultLinesEn[i] : preview.lines[i]}
                    onChange={e => change({ [englishLines ? "linesEn" : "lines"]: lines.map((item, n) => n === i ? e.target.value : item) })}/>
                </label>)}
              </div>
            </>}
            {page === 2 && <>
              <div className={styles.subheading}>
                <b>{english ? "Music" : "背景音乐"}</b>
                <span>{english ? "Autoplay · Repeat track" : "打开时自动播放 · 单曲循环"}</span>
              </div>
              <div className={styles.music}>
                {songs.map((song, i) => <button key={song.src} aria-pressed={preview.song?.name === song.name} onClick={() => chooseSong(song)}>
                  {song.name}{i === 0 && (english ? " (default)" : "（默认）")}
                </button>)}
                <button onClick={() => songInput.current?.click()}><Music2 size={17}/>{english ? "Upload music" : "上传音乐"}</button>
                <button aria-pressed={!preview.song} onClick={() => chooseSong(null)}>{english ? "No music" : "无音乐"}</button>
              </div>
              <input type="file" hidden ref={songInput} accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/x-wav,.mp3,.m4a,.wav,.ogg" onChange={e => {
                const file = e.target.files?.[0]; if (file) void chooseSong(file); e.target.value = "";
              }}/>
              {letter.song && <strong>{letter.song.name}</strong>}
              <p>{english ? "Choose music you have permission to share. MP3, M4A, WAV or OGG, up to 12 MB. Some browsers require a tap to start playback."
                : "请使用有权分享的 MP3、M4A、WAV 或 OGG，单首最多 12 MB。部分浏览器需轻点画面才能播放。"}</p>
            </>}
          </fieldset>
          <div className={styles.checkout}>
            {!locked && !freeAccess && <label>{english ? "Payment method" : "支付方式"}
              <select aria-label={english ? "Payment method" : "支付方式"} value={method} disabled={Boolean(busy)} onChange={e => setMethod(e.target.value)}>
                <option value="alipay">{english ? "Alipay" : "支付宝"}</option><option value="wechat">{english ? "WeChat Pay" : "微信支付"}</option>
              </select>
            </label>}
            <p aria-live="polite">{status}</p>
            <button className={styles.primary} disabled={Boolean(busy)} onClick={generate}><Link2 size={18}/>{generateLabel}</button>
            <small>{locked ? <a href={english ? "/en" + wordsPath : wordsPath}>{english ? "Create another" : "另做一份"}</a>
              : freeAccess ? (english ? "You can create this link for free." : "你已享有免费生成权益。")
              : english ? `Free for members. Otherwise, ¥${wordsPrice} per letter. After payment, return to this browser to create your link.`
              : `网站会员免费，非会员每份 ${wordsPrice} 元。付款后请回到原浏览器生成链接。`}</small>
          </div>
        </div>
      </div>
      {!english && <section className={styles.gift}>
        <h2>{wordsTitleZh}</h2>
        <p>在「我想对你说·私人放映厅」，用 15 张照片、10 句心里话和一首歌，把共同的回忆做成一份有情绪价值的高级定制礼物。</p>
      </section>}
      <dialog className={styles.dialog} ref={dialog} onClose={() => setExpanded(false)}>
        {expanded && <LetterScene letter={preview} settings={settings} english={english}/>}
        <button className={styles.close} aria-label={english ? "Back to editor" : "返回编辑"} onClick={() => dialog.current?.close()}>
          <X size={15}/>{english ? <span>Back<span> to editor</span></span> : "返回编辑"}
        </button>
      </dialog>
    </div>
  );
}
