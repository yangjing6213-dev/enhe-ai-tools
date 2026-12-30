"use client";

import { useEffect, useRef, useState } from "react";
import {
  KEYWORD_PRESETS, NEWYEAR_TEMPLATES, RELATIONS, blessingFor, wrapText,
  type NewYearTemplateId, type RelationId,
} from "@/lib/newyear-card";

const W = 1080, H = 1440;

function draw(ctx: CanvasRenderingContext2D, opts: {
  templateId: NewYearTemplateId; name: string; from: string; keyword: string; blessing: string; watermark: boolean;
}) {
  const t = NEWYEAR_TEMPLATES.find((x) => x.id === opts.templateId) ?? NEWYEAR_TEMPLATES[0];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // deterministic decorations (seeded, no random layout drift)
  let seed = 2027;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  ctx.fillStyle = t.accent;
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H * 0.55, 2 + rnd() * 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = t.accent; ctx.lineWidth = 3; ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.textAlign = "center";
  ctx.fillStyle = t.accent; ctx.font = "700 44px 'Noto Sans SC', sans-serif";
  ctx.fillText("2027 · 跨年快乐", W / 2, 210);
  ctx.fillStyle = t.fg; ctx.font = "900 150px 'Noto Serif SC', serif";
  ctx.fillText("新年好", W / 2, 390);
  ctx.font = "600 52px 'Noto Sans SC', sans-serif"; ctx.fillStyle = t.sub;
  ctx.fillText(opts.name ? `致 ${opts.name}` : "致亲爱的你", W / 2, 500);
  ctx.fillStyle = t.accent; ctx.font = "700 40px 'Noto Sans SC', sans-serif";
  ctx.fillText("我的 2027 年度关键词", W / 2, 640);
  ctx.fillStyle = t.fg; ctx.font = "900 170px 'Noto Serif SC', serif";
  ctx.fillText(opts.keyword || "突破", W / 2, 830);
  ctx.font = "500 46px 'Noto Sans SC', sans-serif"; ctx.fillStyle = t.sub;
  wrapText(opts.blessing, 16).slice(0, 3).forEach((line, i) => ctx.fillText(line, W / 2, 960 + i * 72));
  ctx.font = "600 42px 'Noto Sans SC', sans-serif"; ctx.fillStyle = t.fg;
  if (opts.from) ctx.fillText(`—— ${opts.from}`, W / 2, 1240);
  ctx.font = "500 32px 'Noto Sans SC', sans-serif"; ctx.fillStyle = t.sub;
  ctx.fillText("恩禾 ENHE AI · 跨年贺卡", W / 2, 1330);
  if (opts.watermark) {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.5);
    ctx.font = "900 110px 'Noto Sans SC', sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillText("预览 · ENHE", 0, 0); ctx.restore();
  }
}

export function NewYearCardTool({ entitled }: { entitled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [keyword, setKeyword] = useState("突破");
  const [relation, setRelation] = useState<RelationId>("friend");
  const [templateId, setTemplateId] = useState<NewYearTemplateId>("fireworks");
  const [blessingIndex, setBlessingIndex] = useState(0);
  const [customBlessing, setCustomBlessing] = useState("");
  const blessing = customBlessing.trim() || blessingFor(relation, blessingIndex);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    draw(ctx, { templateId, name: name.trim(), from: from.trim(), keyword: keyword.trim(), blessing, watermark: !entitled });
  }, [templateId, name, from, keyword, blessing, entitled]);

  function download() {
    if (!entitled) return;
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    draw(ctx, { templateId, name: name.trim(), from: from.trim(), keyword: keyword.trim(), blessing, watermark: false });
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "enhe-2027-newyear-card.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, "image/png");
  }

  const inputCls = "min-h-11 w-full rounded-xl border border-border bg-background px-3";
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">送给谁<input className={inputCls} value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="如：小禾" /></label>
          <label className="text-sm font-semibold">署名<input className={inputCls} value={from} maxLength={12} onChange={(e) => setFrom(e.target.value)} placeholder="你的名字" /></label>
        </div>
        <div>
          <p className="text-sm font-semibold">关系</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {RELATIONS.map((r) => (
              <button key={r.id} type="button" onClick={() => { setRelation(r.id); setBlessingIndex(0); }}
                className={`min-h-11 rounded-full px-4 font-bold ${relation === r.id ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{r.name}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">2027 年度关键词</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {KEYWORD_PRESETS.map((k) => (
              <button key={k} type="button" onClick={() => setKeyword(k)}
                className={`min-h-11 rounded-full px-4 font-bold ${keyword === k ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{k}</button>
            ))}
          </div>
          <input className={`${inputCls} mt-3`} value={keyword} maxLength={6} onChange={(e) => setKeyword(e.target.value)} placeholder="或自己写一个词（≤6字）" />
        </div>
        <div>
          <p className="text-sm font-semibold">模板风格{entitled ? "（6 套已解锁）" : "（免费预览 3 套，买断解锁另外 3 套）"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {NEWYEAR_TEMPLATES.map((t) => {
              const locked = !t.free && !entitled;
              return (
                <button key={t.id} type="button" disabled={locked} onClick={() => setTemplateId(t.id)}
                  className={`min-h-11 rounded-full px-4 font-bold disabled:opacity-50 ${templateId === t.id ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {t.name}{locked ? " 🔒" : ""}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">祝福文案</p>
          <p className="mt-2 rounded-xl bg-muted p-3 text-sm">{blessing}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-full bg-muted px-4 font-bold" onClick={() => { setCustomBlessing(""); setBlessingIndex((i) => i + 1); }}>换一句</button>
          </div>
          <input className={`${inputCls} mt-3`} value={customBlessing} maxLength={60} onChange={(e) => setCustomBlessing(e.target.value)} placeholder={entitled ? "或自己写祝福（≤60字）" : "买断后可用完整文案包，也可先自己写一句"} />
        </div>
        {entitled ? (
          <button type="button" onClick={download} className="min-h-11 w-full rounded-full bg-primary px-6 py-3 font-black text-primary-foreground">
            下载高清无水印贺卡（1080×1440 PNG）
          </button>
        ) : (
          <a href="#buy" className="block min-h-11 rounded-full bg-primary px-6 py-3 text-center font-black text-primary-foreground">
            9.9 元买断解锁高清无水印下载
          </a>
        )}
        <p className="text-sm text-muted-foreground">免费预览带水印、不可下载；没有免费下载试用版。贺卡只在你的浏览器生成，不上传名字。</p>
      </div>
      <div>
        <canvas ref={canvasRef} width={W} height={H} className="w-full rounded-3xl border border-border shadow" aria-label="跨年贺卡预览" />
        <p className="mt-2 text-center text-sm text-muted-foreground">竖版 1080×1440，适合朋友圈 / 小红书{entitled ? "" : "（预览带水印）"}</p>
      </div>
    </div>
  );
}
