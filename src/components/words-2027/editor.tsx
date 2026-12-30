"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download, Expand, ExternalLink, Film, Images, Link2, LockKeyhole, MessageCircleHeart, Music2, Plus, RotateCcw, X } from "lucide-react";
import { demoPhotos, defaultLines, fingerprint, maxShareBytes, validateLetter, type Letter, type Song } from "@/lib/words-2027/letter";
import { wordsOrderPath, wordsPath, wordsPrice } from "@/lib/words-2027/product";
import { draft, photoSource, readSong } from "./files";
import { LetterScene } from "./scene";
import styles from "./editor.module.css";

const tabs = [
  { label: "照片", icon: Images },
  { label: "想说的话", icon: MessageCircleHeart },
  { label: "配乐", icon: Music2 },
];
const emptyLetter: Letter = { to: "", from: "", lines: defaultLines, photos: [], song: null };
const tempKey = "words-2027-return";

function login(path: string) {
  location.assign("/login?returnTo=" + encodeURIComponent(path));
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
  return value;
}

function ShareResult({ url }: { url: string }) {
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
      setFeedback("链接已复制，可以发给 TA 了。");
    } catch {
      field.current?.select();
      setFeedback("请长按或右键复制上方链接。");
    }
  }
  return (
    <section className={`${styles.panel} ${styles.result}`}>
      <h2>作品已生成</h2>
      <figure className={styles.qr}>
        <QRCodeCanvas ref={canvas} value={url} size={636} level="M" marginSize={4}
          style={{ width: "100%", height: "auto" }} hidden={Boolean(png)} aria-label="作品分享二维码" />
        {png && <Image src={png} alt="作品分享二维码" width={212} height={212} unoptimized />}
        <figcaption>扫码打开作品，也可以长按保存二维码</figcaption>
      </figure>
      <input ref={field} aria-label="分享链接" readOnly value={url} onFocus={e => e.target.select()}/>
      <div className={styles.shareActions}>
        <button className={styles.primary} onClick={copy}><Copy size={17}/>复制链接</button>
        {png && <a href={png} download="ENHE-2027.png"><Download size={17}/>保存二维码</a>}
      </div>
      <p role="status">{feedback || "链接和二维码都能打开作品，请只发给信任的人。"}</p>
      <div>
        <a href={url} target="_blank" rel="noopener noreferrer">打开作品<ExternalLink size={15}/></a>
        <a href={wordsPath}>另做一份</a>
      </div>
    </section>
  );
}

export function LetterEditor({ owner, songs, orderId, resume, freeAccess }: {
  owner?: string; songs: Song[]; orderId?: string; resume: boolean; freeAccess: boolean;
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
  const coverIndex = letter.coverIndex ?? 0;
  const dialog = useRef<HTMLDialogElement>(null);
  const photosInput = useRef<HTMLInputElement>(null);
  const songInput = useRef<HTMLInputElement>(null);
  const settings = useRef({ volume: 55, paused: false });
  const replaceIndex = useRef<number | null>(null);
  const orderKey = "order/" + owner + "/" + orderId;
  const locked = Boolean(orderId);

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
        if (response.status === 401) return login(wordsOrderPath(orderId));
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
        setLetter(saved);
        setNotice(orderId ? "已恢复订单草稿，点击生成时会核对付款状态。" : "草稿已恢复，请核对内容。");
      } else {
        setNotice("本机未找到草稿。请回到制作时的浏览器，勿重复付款。");
      }
    }
    restore().catch(error => {
      if (active) setNotice(error instanceof DOMException ? "无法读取本机草稿，请允许浏览器存储。" : "无法查询分享链接，请刷新重试，勿重复付款。");
    }).finally(() => { if (active) setBusy(""); });
    return () => { active = false; };
  }, [orderId, orderKey, owner, resume]);

  function change(changes: Partial<Letter>) {
    setLetter(prev => ({ ...prev, ...changes }));
    setNotice("");
  }

  function removePhoto(index: number) {
    const photos = letter.photos.filter((_, i) => i !== index);
    const nextCover = index === coverIndex ? 0 : coverIndex - Number(index < coverIndex);
    change({ photos, coverIndex: nextCover });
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
    try {
      for (const [i, file] of selected.entries()) {
        setBusy("正在处理照片 " + (i + 1) + " / " + selected.length);
        next[index ?? next.length] = await photoSource(file);
      }
      change({ photos: next });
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
    if (orderId && !owner) return login(wordsOrderPath(orderId));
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
        if (!owner) return login(wordsPath + "?resume=1");
        const response = await request("checkout", { digest, paymentMethod: method });
        if (response.status === 401) return login(wordsPath + "?resume=1");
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
        if (orderId) return login(wordsOrderPath(orderId));
        await saveBeforeRedirect();
        return login(wordsPath + "?resume=1");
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
    to: letter.to.trim() || "小禾", from: letter.from.trim(),
    lines: letter.lines.map((line, i) => line.trim() || defaultLines[i]),
    photos: [...letter.photos, ...demoPhotos.slice(letter.photos.length)], song: preset ?? letter.song,
  };

  const heading = <header className={styles.heading}>
    <h1><em>AI</em> 想对你说</h1>
    <p>2027 年想对 TA 说的话，藏在这张电影票里。</p>
  </header>;
  if (url) return <div className={styles.editor}>{heading}<ShareResult url={url}/></div>;
  if (orderId && !letter.photos.length) return (
    <div className={styles.editor}>
      {heading}
      <section className={`${styles.panel} ${styles.result}`}>
        <p role="status">{busy || notice}</p>
        {!busy && (!owner
          ? <button className={styles.primary} onClick={() => login(wordsOrderPath(orderId))}>登录后查看订单</button>
          : <button className={styles.primary} onClick={() => location.reload()}>重新查询</button>)}
      </section>
    </div>
  );

  return (
    <div className={styles.editor}>
      {heading}
      <div className={styles.workspace}>
        <div className={styles.viewer}>
          <div className={styles.stage}>
            {!expanded && <LetterScene key={version} letter={preview} settings={settings}/>}
          </div>
          <div className={styles.toolbar}>
            <span><Film size={16}/>{letter.photos.length < 15 ? "含示例照片" : "作品预览"}</span>
            <button onClick={() => setVersion(v => v + 1)}><RotateCcw size={16}/>重播</button>
            <button onClick={() => { setExpanded(true); dialog.current?.showModal(); }}><Expand size={16}/>全屏预览</button>
          </div>
          <p className={styles.hint}><LockKeyhole size={15}/>免费预览只在本机进行，生成链接时才会上传照片、留言和音乐。生成后可复制链接或保存二维码，请只分享给信任的人。</p>
        </div>

        <div className={styles.panel}>
          <div className={styles.tabs}>
            {tabs.map(({ icon: Icon, label }, i) => (
              <button type="button" key={label} aria-pressed={page === i} onClick={() => { setChoosingCover(false); setPage(i); }}>
                <Icon size={17}/>{label}
              </button>
            ))}
          </div>
          <fieldset className={styles.fields} disabled={locked || Boolean(busy)}>
            {page === 0 && <>
              <div className={styles.pair}>
                <label>送给谁<input value={letter.to} onChange={e => change({ to: e.target.value })} placeholder="例如 小禾" maxLength={12}/></label>
                <label>你的署名<input value={letter.from} onChange={e => change({ from: e.target.value })} placeholder="选填" maxLength={12}/></label>
              </div>
              <div className={styles.subheading}><b>我们的照片</b><span>{letter.photos.length} / 15</span></div>
              <input type="file" ref={photosInput} hidden multiple accept="image/jpeg,image/png,image/webp"
                onChange={e => { void processFiles(e.target.files); e.target.value = ""; }}/>
              {!letter.photos.length ? (
                <button className={styles.drop} onClick={() => pick(null)} onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); if (!locked && !busy) { replaceIndex.current = null; void processFiles(e.dataTransfer.files); } }}>
                  <Images size={32} strokeWidth={1.6}/>
                  <b>选择 15 张照片</b>
                  <span>可分批添加或拖入，支持 JPG、PNG、WebP</span>
                </button>
              ) : (
                <>
                  <div className={styles.cover}>
                    <b>放映票照片</b>
                    <span aria-live="polite">第 {coverIndex + 1} 张</span>
                    {!locked && <button type="button" onClick={() => setChoosingCover(!choosingCover)}>
                      {choosingCover ? "取消选择" : "选择票面照片"}
                    </button>}
                  </div>
                  <div className={styles.tiles}>
                    {letter.photos.map((src, index) => <div key={index}>
                      <button style={{ backgroundImage: 'url("' + src + '")' }}
                        aria-label={choosingCover ? "将第 " + (index + 1) + " 张设为票面" : "替换照片 " + (index + 1)}
                        aria-pressed={choosingCover ? index === coverIndex : undefined}
                        onClick={() => selectPhoto(index)}>
                        {index === coverIndex && <span className={styles.coverBadge}>票面</span>}
                      </button>
                      {!locked && !choosingCover && <button aria-label={"移除照片 " + (index + 1)} onClick={() => removePhoto(index)}><X size={12}/></button>}
                    </div>)}
                    {!choosingCover && letter.photos.length < 15 && <button onClick={() => pick(null)} aria-label="继续添加照片"><Plus size={20}/></button>}
                  </div>
                </>
              )}
              {!locked && <p>{!letter.photos.length ? "上传后可任选一张印在放映票上，默认使用第一张。" :
                choosingCover ? "点选一张照片作为票面，相册顺序不变。" : "点击照片可替换，点击右上角的 × 可移除。"}</p>}
            </>}
            {page === 1 && <>
              <div className={styles.subheading}><b>想说的话</b><span>按顺序播放，每句最多 36 字</span></div>
              <div className={styles.lines}>
                {letter.lines.map((line, i) => <label key={i}>
                  {String(i + 1).padStart(2, "0")}
                  <input aria-label={"第 " + (i + 1) + " 句想说的话"} value={line} maxLength={36} placeholder={defaultLines[i]}
                    onChange={e => change({ lines: letter.lines.map((item, n) => n === i ? e.target.value : item) })}/>
                </label>)}
              </div>
            </>}
            {page === 2 && <>
              <div className={styles.subheading}><b>背景音乐</b><span>打开时自动播放 · 单曲循环</span></div>
              <div className={styles.music}>
                {songs.map((song, i) => <button key={song.src} aria-pressed={preview.song?.name === song.name} onClick={() => chooseSong(song)}>
                  {song.name}{i === 0 && "（默认）"}
                </button>)}
                <button onClick={() => songInput.current?.click()}><Music2 size={17}/>上传音乐</button>
                <button aria-pressed={!preview.song} onClick={() => chooseSong(null)}>无音乐</button>
              </div>
              <input type="file" hidden ref={songInput} accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/x-wav,.mp3,.m4a,.wav,.ogg" onChange={e => {
                const file = e.target.files?.[0]; if (file) void chooseSong(file); e.target.value = "";
              }}/>
              {letter.song && <strong>{letter.song.name}</strong>}
              <p>请使用有权分享的 MP3、M4A、WAV 或 OGG，单首最多 12 MB。部分浏览器需轻点画面才能播放。</p>
            </>}
          </fieldset>
          <div className={styles.checkout}>
            {!locked && !freeAccess && <label>支付方式
              <select value={method} disabled={Boolean(busy)} onChange={e => setMethod(e.target.value)}>
                <option value="alipay">支付宝</option><option value="wechat">微信支付</option>
              </select>
            </label>}
            <p aria-live="polite">{busy || notice}</p>
            <button className={styles.primary} disabled={Boolean(busy)} onClick={generate}><Link2 size={18}/>
              {locked ? "生成分享链接" : !owner ? "登录后生成分享链接" : freeAccess ? "免费生成分享链接" : `支付 ${wordsPrice} 元生成分享链接`}
            </button>
            <small>{locked ? <a href={wordsPath}>另做一份</a> : freeAccess ? "你已享有免费生成权益。" :
              <>网站会员免费，非会员每份 {wordsPrice} 元。{!freeAccess && "付款后请回到原浏览器生成链接。"}</>}</small>
          </div>
        </div>
      </div>
      <dialog className={styles.dialog} ref={dialog} onClose={() => setExpanded(false)}>
        {expanded && <LetterScene letter={preview} settings={settings}/>}
        <button className={styles.close} onClick={() => dialog.current?.close()}><X size={15}/>返回编辑</button>
      </dialog>
    </div>
  );
}
