"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { NEWYEAR_TEMPLATES, SURPRISES, type SharePayload } from "@/lib/newyear-card";

const css = `
@keyframes ny-float{0%,100%{transform:translateY(0) rotate(var(--r))}50%{transform:translateY(-7px) rotate(var(--r))}}
@keyframes ny-burst{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--x),var(--y)) scale(.2);opacity:0}}
@keyframes ny-fall{0%{transform:translateY(-4%) rotate(0);opacity:0}12%{opacity:.85}100%{transform:translateY(105%) rotate(300deg);opacity:0}}
@keyframes ny-glow{0%,100%{opacity:.55}50%{opacity:1}}
.ny-card{transition:transform .9s cubic-bezier(.2,.8,.25,1);transform-style:preserve-3d;position:relative}
.ny-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:22px;overflow:hidden}
.ny-back{transform:rotateY(180deg)}
@media (prefers-reduced-motion:reduce){.ny-anim{animation:none!important}.ny-card{transition:none}}
`;

export function BlindBox({ data, customBg }: { data: SharePayload; customBg?: string | null }) {
  const tpl = NEWYEAR_TEMPLATES.find((t) => t.id === data.tpl) ?? NEWYEAR_TEMPLATES[2];
  const [opened, setOpened] = useState<number | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const [burst, setBurst] = useState(0);
  const surprises = useMemo(() => {
    const seed = [...data.to + data.kw].reduce((a, c) => a + c.charCodeAt(0), 0);
    return Array.from({ length: 5 }, (_, i) => SURPRISES[(seed + i * 5) % SURPRISES.length]);
  }, [data.to, data.kw]);
  const petals = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    left: (i * 37) % 100, delay: (i % 9) * 0.9, dur: 7 + (i % 5), size: 5 + (i % 4) * 2,
  })), []);
  const dark = tpl.id === "fireworks" || tpl.id === "starry";
  const pick = (i: number) => {
    if (opened === null) { setOpened(i); setBurst(Date.now()); setTimeout(() => setFlipped(new Set([i])), 650); }
    else setFlipped((s) => new Set(s).add(i));
  };
  const bgStyle = customBg
    ? { backgroundImage: `linear-gradient(rgba(60,40,30,.18),rgba(60,40,30,.30)),url(${customBg})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: `radial-gradient(120% 90% at 20% 0%, ${tpl.accent}55, transparent 55%),radial-gradient(100% 80% at 90% 100%, ${tpl.accent}44, transparent 60%),linear-gradient(160deg,${tpl.bg[0]},${tpl.bg[1]})` };
  const fg = customBg ? "#fffaf2" : tpl.fg, sub = customBg ? "#ffeedd" : tpl.sub;

  return (
    <div className="relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[28px] px-5 pb-6 pt-7 shadow-2xl" style={{ ...bgStyle, color: fg, minHeight: 620 }}>
      <style>{css}</style>
      {petals.map((p, i) => (
        <span key={i} aria-hidden className="ny-anim pointer-events-none absolute top-0 rounded-full"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.4, background: dark ? "#ffe9b8" : "#ffffffcc", filter: "blur(.4px)", animation: `ny-fall ${p.dur}s linear ${p.delay}s infinite` }} />
      ))}
      {burst > 0 && Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2, d = 90 + (i % 5) * 34;
        return <span key={`${burst}-${i}`} aria-hidden className="ny-anim pointer-events-none absolute left-1/2 top-[42%] h-2 w-2 rounded-full"
          style={{ background: i % 3 ? "#ffd9a0" : "#ffb7c5", ["--x" as string]: `${Math.cos(a) * d}px`, ["--y" as string]: `${Math.sin(a) * d}px`, animation: "ny-burst 1.15s ease-out forwards" }} />;
      })}
      <p className="relative text-center text-[11px] font-bold tracking-[.45em]" style={{ color: sub }}>HAPPY NEW YEAR · 2027</p>
      <h2 className="relative mt-2 text-center text-[26px] font-black leading-snug">
        {opened === null ? <>有一份跨年盲盒<br />等你亲手拆开</> : <>致 {data.to}</>}
      </h2>
      <p className="relative mt-1 text-center text-sm" style={{ color: sub }}>
        {opened === null ? "六张卡背，凭直觉选一张 · 每一张都藏着好运" : "其余卡背也点开看看，都是给你的小惊喜"}
      </p>

      <div className="relative mt-5 grid grid-cols-3 gap-3" style={{ perspective: 900 }}>
        {Array.from({ length: 6 }, (_, i) => {
          const isMain = opened === i, isFlip = flipped.has(i);
          return (
            <button key={i} type="button" onClick={() => pick(i)} aria-label={`拆开第${i + 1}张贺卡盲盒`}
              className="ny-card ny-anim aspect-[3/4.1] w-full cursor-pointer"
              style={{ transform: isFlip ? "rotateY(180deg)" : undefined, ["--r" as string]: `${[-2, 1.5, -1, 2, -1.5, 1][i]}deg`, animation: isFlip ? undefined : `ny-float ${3.4 + i * .35}s ease-in-out ${i * .25}s infinite` }}>
              <span className="ny-face flex flex-col items-center justify-center gap-2 border shadow-lg"
                style={{ background: `linear-gradient(155deg,${dark ? "#ffffff22" : "#ffffffb8"},${dark ? "#ffffff10" : "#ffffff66"})`, borderColor: `${tpl.accent}88`, backdropFilter: "blur(6px)" }}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-black shadow-inner"
                  style={{ background: `radial-gradient(circle at 35% 30%,#ffe9c9,${tpl.accent})`, color: "#7a5230" }}>福</span>
                <span className="text-[10px] font-bold tracking-[.3em]" style={{ color: sub }}>2027</span>
                <span className="ny-anim text-[10px]" style={{ color: tpl.accent, animation: "ny-glow 2s ease-in-out infinite" }}>✦ 点我拆开 ✦</span>
              </span>
              <span className="ny-face ny-back flex flex-col items-center justify-center gap-1 border p-2.5 text-center shadow-lg"
                style={{ background: isMain ? `linear-gradient(160deg,#fffdf8,#fdf1e0)` : `linear-gradient(160deg,#fffdf8ee,#fdf1e0dd)`, borderColor: `${tpl.accent}aa`, color: "#6e5546" }}>
                {isMain ? <>
                  <span className="text-[10px] tracking-[.35em] text-[#a68b76]">你的年度关键词</span>
                  <span className="text-[30px] font-black leading-tight" style={{ color: tpl.accent === "#ffd166" ? "#c98a2d" : tpl.accent }}>{data.kw}</span>
                  <span className="text-[11px] leading-relaxed text-[#8c7361]">{data.msg}</span>
                  <span className="mt-1 text-[11px] font-bold text-[#a68b76]">— {data.from || "爱你的人"}</span>
                </> : <>
                  <span className="text-base" style={{ color: tpl.accent }}>✿</span>
                  <span className="text-[12px] font-bold leading-relaxed">{surprises[(i + 5 - (opened ?? 0)) % 5]}</span>
                </>}
              </span>
            </button>
          );
        })}
      </div>

      {!data.paid && <p className="pointer-events-none absolute inset-x-0 top-[46%] -rotate-12 text-center text-2xl font-black tracking-widest opacity-25">预览 ENHE</p>}
      <p className="relative mt-6 text-center text-xs" style={{ color: sub }}>
        <Link href="/online-tools/newyear-card" className="font-bold underline decoration-dotted underline-offset-4">恩禾 ENHE AI 跨年贺卡</Link>
        {" "}· 也为重要的人做一张
      </p>
    </div>
  );
}
