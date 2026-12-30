"use client";
import { useMemo, useRef, useState } from "react";
import { CardExperience } from "./card-experience";
import {
  BLESSINGS, KEYWORD_PRESETS, MAX_CARD_LINES, MAX_CARD_PHOTOS, NEWYEAR_MUSIC, NEWYEAR_THEMES, RELATIONS,
  defaultLines, encodeShare, type NewYearMusicId, type NewYearThemeId, type RelationId,
} from "@/lib/newyear-card";
import { ThemeIcon } from "./theme-art";

interface PhotoItem { url: string; uploaded: boolean }

export function NewYearCardTool({ entitled }: { entitled: boolean }) {
  const [to, setTo] = useState("小禾");
  const [from, setFrom] = useState("");
  const [relation, setRelation] = useState<RelationId>("friend");
  const [kw, setKw] = useState("突破");
  const [customKw, setCustomKw] = useState("");
  const [theme, setTheme] = useState<NewYearThemeId>("sakura");
  const [music, setMusic] = useState<NewYearMusicId>("warm-hug");
  const [customAudio, setCustomAudio] = useState<string | null>(null);
  const [msgIdx, setMsgIdx] = useState(0);
  const [customMsg, setCustomMsg] = useState("");
  const [lines, setLines] = useState<string[]>(() => defaultLines("friend", "突破"));
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoNote, setPhotoNote] = useState("");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const keyword = (customKw.trim() || kw).slice(0, 6);
  const msg = customMsg.trim() || BLESSINGS[relation][msgIdx % BLESSINGS[relation].length];
  const cleanLines = lines.map((l) => l.trim()).filter(Boolean).slice(0, MAX_CARD_LINES);
  const sharePhotos = photos.filter((p) => p.uploaded).map((p) => p.url);
  const linesKey = cleanLines.join("|"), photosKey = sharePhotos.join("|");
  const data = useMemo(() => ({
    to: to.trim() || "朋友", from: from.trim(), kw: keyword, msg, tpl: "minimal" as const, theme, music,
    paid: entitled, exp: entitled ? undefined : Date.now() + 7 * 864e5,
    lines: linesKey ? linesKey.split("|") : [], photos: photosKey ? photosKey.split("|") : [],
  }), [to, from, keyword, msg, theme, music, entitled, linesKey, photosKey]);
  const copy = async () => { await navigator.clipboard.writeText(`${location.origin}/online-tools/newyear-card/share?d=${encodeShare(data)}`).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = [...files].filter((f) => f.type.startsWith("image/")).slice(0, MAX_CARD_PHOTOS - photos.length);
    if (!picked.length) { setPhotoNote(`最多 ${MAX_CARD_PHOTOS} 张照片`); return; }
    setUploading(true); setPhotoNote("");
    const items: PhotoItem[] = [];
    let needLogin = false;
    for (const f of picked) {
      try {
        const fd = new FormData(); fd.append("file", f);
        const res = await fetch("/api/newyear-card/photos", { method: "POST", body: fd });
        if (res.status === 401) { needLogin = true; items.push({ url: URL.createObjectURL(f), uploaded: false }); continue; }
        if (!res.ok) throw new Error("upload");
        const { url } = await res.json() as { url: string };
        items.push({ url, uploaded: true });
      } catch { items.push({ url: URL.createObjectURL(f), uploaded: false }); }
    }
    setPhotos((prev) => [...prev, ...items].slice(0, MAX_CARD_PHOTOS));
    setUploading(false);
    setPhotoNote(needLogin
      ? "照片已在本机预览；登录后重新上传，照片才会进入分享链接（收卡人才能看到）。"
      : items.some((i) => !i.uploaded) ? "有照片上传失败，仅本机预览，不会进入分享链接。" : "照片已上传，会随分享链接送达收卡人。");
  };

  const input = "min-h-11 w-full rounded-2xl border border-border bg-background px-3 py-2";
  const chip = (on: boolean) => `min-h-10 rounded-full px-3.5 py-1.5 text-sm font-bold ${on ? "bg-primary text-primary-foreground" : "bg-muted"}`;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_440px]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">送给谁<input className={input} value={to} maxLength={12} onChange={(e) => setTo(e.target.value)} placeholder="收卡人名字" /></label>
          <label className="text-sm font-bold">你的署名<input className={input} value={from} maxLength={12} onChange={(e) => setFrom(e.target.value)} placeholder="例如：一直陪你的人" /></label>
        </div>
        <div><p className="mb-2 text-sm font-bold">你们的关系</p>
          <div className="flex flex-wrap gap-2">{RELATIONS.map((r) => <button key={r.id} type="button" className={chip(relation === r.id)} onClick={() => { setRelation(r.id); setMsgIdx(0); }}>{r.name}</button>)}</div></div>
        <div><p className="mb-2 text-sm font-bold">年度关键词</p>
          <div className="flex flex-wrap gap-2">{KEYWORD_PRESETS.map((k) => <button key={k} type="button" className={chip(!customKw && kw === k)} onClick={() => { setKw(k); setCustomKw(""); }}>{k}</button>)}
          <input className="min-h-10 w-32 rounded-full border border-border bg-background px-3 text-sm" value={customKw} maxLength={6} onChange={(e) => setCustomKw(e.target.value)} placeholder="自定义≤6字" /></div></div>
        <div><p className="mb-2 text-sm font-bold">上传照片（最多 {MAX_CARD_PHOTOS} 张 · {photos.length}/{MAX_CARD_PHOTOS}）</p>
          <p className="mb-2 text-xs text-muted-foreground">照片会用在背景照片墙和最后的环形画廊里。登录后上传的照片随分享链接送达；未登录仅本机预览。</p>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <span key={i} className="relative h-16 w-16 overflow-hidden rounded-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`照片 ${i + 1}`} className="h-full w-full object-cover" />
                <button type="button" aria-label={`删除第${i + 1}张照片`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                  className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs font-bold text-white">✕</button>
                {!p.uploaded && <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-[9px] text-white">仅预览</span>}
              </span>
            ))}
            {photos.length < MAX_CARD_PHOTOS && (
              <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()}
                className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border text-xs font-bold text-muted-foreground">
                <span className="text-xl">＋</span>{uploading ? "上传中" : "加照片"}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
          {photoNote && <p className="mt-2 text-xs text-muted-foreground">{photoNote}</p>}
        </div>
        <div><p className="mb-2 text-sm font-bold">想说的话（{MAX_CARD_LINES} 句，撕票后逐句播放）</p>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <label key={i} className="flex items-center gap-2 text-sm">
                <span className="w-6 shrink-0 text-center font-black text-muted-foreground">{i + 1}</span>
                <input className={input} value={l} maxLength={40} onChange={(e) => setLines(lines.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`第 ${i + 1} 句想说的话`} />
              </label>
            ))}
          </div>
          <button type="button" className={`${chip(false)} mt-2`} onClick={() => setLines(defaultLines(relation, keyword))}>按关系重新生成 10 句</button>
        </div>
        <div><p className="mb-2 text-sm font-bold">画廊结尾祝福</p>
          <p className="rounded-2xl bg-muted p-3 text-sm">{msg}</p>
          <button type="button" className={`${chip(false)} mt-2`} onClick={() => { setCustomMsg(""); setMsgIdx((i) => i + 1); }}>换一句</button>
          <textarea className={`${input} mt-2`} rows={2} maxLength={80} value={customMsg} onChange={(e) => setCustomMsg(e.target.value)} placeholder="或写你自己的话（≤80字），留空用上面的" /></div>
        <div><p className="mb-2 text-sm font-bold">氛围主题{entitled ? "" : "（带🔒为会员/买断解锁）"}</p>
          <div className="grid grid-cols-3 gap-2">{NEWYEAR_THEMES.map((t) => {
            const locked = !t.free && !entitled;
            return <button key={t.id} type="button" disabled={locked} onClick={() => setTheme(t.id)}
              className={`rounded-3xl border-2 p-2.5 text-center ${theme === t.id ? "border-primary" : "border-transparent"} ${locked ? "opacity-45" : ""}`}
              style={{ background: `linear-gradient(160deg,${t.bg[0]},${t.bg[1]})`, color: t.fg }}>
              <span className="flex justify-center"><ThemeIcon id={t.id} accent={t.accent} soft={t.soft} size={44} /></span>
              <span className="mt-1 block text-xs font-black">{locked ? "🔒" : ""}{t.name}</span>
              <span className="block text-[10px] opacity-70">{t.en}</span></button>;
          })}</div></div>
        <div><p className="mb-2 text-sm font-bold">背景音乐（5 首治愈暖心英文歌 · 循环播放）</p>
          <div className="flex flex-wrap gap-2">{NEWYEAR_MUSIC.map((m) => (
            <button key={m.id} type="button" className={chip(!customAudio && music === m.id)} title={m.desc} onClick={() => { setMusic(m.id); setCustomAudio(null); }}>{m.en} · {m.name}</button>))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">5 首为原创程序合成的英文治愈旋律（Warm Hug / Moonlight Lullaby / Sakura Breeze / Slow Morning / Golden Hour Glow），无版权风险，随分享链接送达；收卡人撕票时播放，底部播放器可调音量、切歌。</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className={`${chip(!!customAudio)} cursor-pointer`}>上传我的音乐<input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCustomAudio(URL.createObjectURL(f)); }} /></label>
            {customAudio && <button type="button" className={chip(false)} onClick={() => setCustomAudio(null)}>移除上传音乐</button>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">自己上传的音乐只在本机预览播放，不进入分享链接；分享给对方的是上面选的预设音乐。</p></div>
        <div className="rounded-2xl bg-muted p-4">
          <p className="font-black">生成分享链接，发给想送的人</p>
          <p className="mt-1 text-sm text-muted-foreground">对方手机打开：照片墙背景里有一张跨年票，亲手撕开后逐句播放你的 10 句话，最后是照片环形画廊，背景音乐循环播放。{entitled ? "买断版无水印、链接长期有效。" : "免费版带预览水印、链接 7 天有效；9.9元买断去水印并长期有效。"}</p>
          <button type="button" onClick={copy} className="mt-3 min-h-11 rounded-full bg-primary px-6 py-2.5 font-bold text-primary-foreground">{copied ? "已复制，去粘贴发送吧" : "复制贺卡分享链接"}</button>
        </div>
      </div>
      <div className="lg:sticky lg:top-6">
        <p className="mb-2 text-center text-sm font-bold text-muted-foreground">手机预览 · 撕票试玩</p>
        <CardExperience data={data} photos={photos.map((p) => p.url)} customAudio={customAudio} />
      </div>
    </div>
  );
}
