"use client";
import { useMemo, useState } from "react";
import { BlindBox } from "./blind-box";
import { BLESSINGS, KEYWORD_PRESETS, NEWYEAR_MUSIC, NEWYEAR_THEMES, RELATIONS, encodeShare, type NewYearMusicId, type NewYearThemeId, type RelationId } from "@/lib/newyear-card";
import { ThemeIcon } from "./theme-art";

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
  const [customBg, setCustomBg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const keyword = (customKw.trim() || kw).slice(0, 6);
  const msg = customMsg.trim() || BLESSINGS[relation][msgIdx % BLESSINGS[relation].length];
  const data = useMemo(() => ({ to: to.trim() || "朋友", from: from.trim(), kw: keyword, msg, tpl: "minimal" as const, theme, music, paid: entitled, exp: entitled ? undefined : Date.now() + 7 * 864e5 }), [to, from, keyword, msg, theme, music, entitled]);
  const copy = async () => { await navigator.clipboard.writeText(`${location.origin}/online-tools/newyear-card/share?d=${encodeShare(data)}`).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); };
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
        <div><p className="mb-2 text-sm font-bold">年度关键词（主卡大字）</p>
          <div className="flex flex-wrap gap-2">{KEYWORD_PRESETS.map((k) => <button key={k} type="button" className={chip(!customKw && kw === k)} onClick={() => { setKw(k); setCustomKw(""); }}>{k}</button>)}
          <input className="min-h-10 w-32 rounded-full border border-border bg-background px-3 text-sm" value={customKw} maxLength={6} onChange={(e) => setCustomKw(e.target.value)} placeholder="自定义≤6字" /></div></div>
        <div><p className="mb-2 text-sm font-bold">治愈祝福</p>
          <p className="rounded-2xl bg-muted p-3 text-sm">{msg}</p>
          <button type="button" className={`${chip(false)} mt-2`} onClick={() => { setCustomMsg(""); setMsgIdx((i) => i + 1); }}>换一句</button>
          <textarea className={`${input} mt-2`} rows={2} maxLength={80} value={customMsg} onChange={(e) => setCustomMsg(e.target.value)} placeholder="或写你自己的话（≤80字），留空用上面的" /></div>
        <div><p className="mb-2 text-sm font-bold">主题模板（卡背图案+正面背景联动）{entitled ? "" : "（带🔒为会员/买断解锁）"}</p>
          <div className="grid grid-cols-3 gap-2">{NEWYEAR_THEMES.map((t) => {
            const locked = !t.free && !entitled;
            return <button key={t.id} type="button" disabled={locked} onClick={() => setTheme(t.id)}
              className={`rounded-3xl border-2 p-2.5 text-center ${theme === t.id ? "border-primary" : "border-transparent"} ${locked ? "opacity-45" : ""}`}
              style={{ background: `linear-gradient(160deg,${t.bg[0]},${t.bg[1]})`, color: t.fg }}>
              <span className="flex justify-center"><ThemeIcon id={t.id} accent={t.accent} soft={t.soft} size={44} /></span>
              <span className="mt-1 block text-xs font-black">{locked ? "🔒" : ""}{t.name}</span>
              <span className="block text-[10px] opacity-70">{t.en}</span></button>;
          })}</div></div>
        <div><p className="mb-2 text-sm font-bold">背景音乐（拆卡时播放）</p>
          <div className="flex flex-wrap gap-2">{NEWYEAR_MUSIC.map((m) => (
            <button key={m.id} type="button" className={chip(!customAudio && music === m.id)} title={m.desc} onClick={() => { setMusic(m.id); setCustomAudio(null); }}>{m.en} · {m.name}</button>))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">预设为程序合成的治愈和弦（原创生成、无版权风险），会随分享链接一起送达；收卡人点开卡片时播放，可静音。</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className={`${chip(!!customAudio)} cursor-pointer`}>上传我的音乐<input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCustomAudio(URL.createObjectURL(f)); }} /></label>
            {customAudio && <button type="button" className={chip(false)} onClick={() => setCustomAudio(null)}>移除上传音乐</button>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">自己上传的音乐只在本机预览播放，不上传服务器、不进入分享链接；分享给对方的是上面选的预设音乐。</p></div>
        <div><p className="mb-2 text-sm font-bold">自定义背景图{entitled ? "" : "（买断解锁）"}</p>
          {entitled ? <>
            <input type="file" accept="image/*" className="text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCustomBg(URL.createObjectURL(f)); }} />
            {customBg && <button type="button" className={`${chip(false)} ml-2`} onClick={() => setCustomBg(null)}>移除背景</button>}
            <p className="mt-1 text-xs text-muted-foreground">图片只在本机浏览器预览、自适应裁切，不上传服务器；分享链接不包含你的图片（保护隐私），收卡人看到的是所选主题模板。</p>
          </> : <p className="text-sm text-muted-foreground">上传你们的合照做背景，9.9元买断后解锁。图片本地预览不上传。</p>}</div>
        <div className="rounded-2xl bg-muted p-4">
          <p className="font-black">生成分享链接，发给想送的人</p>
          <p className="mt-1 text-sm text-muted-foreground">对方手机打开先看到 6 张卡背盲盒，点选拆开、翻面揭晓你的关键词与祝福，其余 5 张是治愈小惊喜。{entitled ? "买断版无水印、链接长期有效。" : "免费版带预览水印、链接 7 天有效；9.9元买断去水印并长期有效。"}</p>
          <button type="button" onClick={copy} className="mt-3 min-h-11 rounded-full bg-primary px-6 py-2.5 font-bold text-primary-foreground">{copied ? "已复制，去粘贴发送吧" : "复制贺卡分享链接"}</button>
        </div>
      </div>
      <div className="lg:sticky lg:top-6">
        <p className="mb-2 text-center text-sm font-bold text-muted-foreground">手机预览 · 点一张卡背试拆</p>
        <BlindBox data={data} customBg={customBg} customAudio={customAudio} />
      </div>
    </div>
  );
}
