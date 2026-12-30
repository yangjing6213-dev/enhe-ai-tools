"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SURPRISES, themeFor, type SharePayload } from "@/lib/newyear-card";
import { FrontScene, ThemeIcon } from "./theme-art";
import { HealingMusic } from "./music";

const css = `
@keyframes ny-float{0%,100%{transform:translateY(0) rotate(var(--r))}50%{transform:translateY(-7px) rotate(var(--r))}}
@keyframes ny-burst{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--x),var(--y)) scale(.2);opacity:0}}
@keyframes ny-fall{0%{transform:translateY(-4%) rotate(0);opacity:0}12%{opacity:.9}100%{transform:translateY(640px) rotate(300deg);opacity:0}}
@keyframes ny-glow{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes ny-shine{0%{transform:translateX(-130%) skewX(-18deg)}100%{transform:translateX(240%) skewX(-18deg)}}
@keyframes ny-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
@keyframes ny-twinkle{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.25)}}
.ny-card{transition:transform .95s cubic-bezier(.2,.8,.25,1);transform-style:preserve-3d;position:relative}
.ny-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:22px;overflow:hidden}
.ny-back{transform:rotateY(180deg)}
@media (prefers-reduced-motion:reduce){.ny-anim{animation:none!important}.ny-card{transition:none}}
`;

export function BlindBox({ data, customBg, customAudio }: { data: SharePayload; customBg?: string | null; customAudio?: string | null }) {
  const theme = themeFor(data);
  const [opened, setOpened] = useState<number | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const [burst, setBurst] = useState(0);
  const [muted, setMuted] = useState(false);
  const musicRef = useRef<HealingMusic | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const surprises = useMemo(() => {
    const seed = [...data.to + data.kw].reduce((a, c) => a + c.charCodeAt(0), 0);
    return Array.from({ length: 5 }, (_, i) => SURPRISES[(seed + i * 5) % SURPRISES.length]);
  }, [data.to, data.kw]);
  const petals = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    left: (i * 37) % 100, delay: (i % 9) * 0.9, dur: 7 + (i % 5), size: 5 + (i % 4) * 2,
  })), []);
  const sparkles = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    left: (i * 53) % 96, top: (i * 37) % 88, delay: (i % 6) * 0.5,
  })), []);
  useEffect(() => () => { musicRef.current?.stop(); audioRef.current?.pause(); }, []);
  // 主题/音乐变化时重置拆卡状态（预览切换即时生效）
  useEffect(() => { setOpened(null); setFlipped(new Set()); }, [data.theme, data.music, customAudio]);

  const startMusic = () => {
    if (muted) return;
    if (customAudio) {
      if (!audioRef.current) { audioRef.current = new Audio(customAudio); audioRef.current.loop = true; }
      void audioRef.current.play().catch(() => {});
    } else if (data.music && data.music !== "none") {
      if (!musicRef.current) musicRef.current = new HealingMusic();
      if (!musicRef.current.playing) musicRef.current.start(data.music);
    }
  };
  const toggleMute = () => {
    const next = !muted; setMuted(next);
    if (next) { musicRef.current?.stop(); audioRef.current?.pause(); }
    else if (opened !== null) { setTimeout(startMusic, 0); }
  };
  const pick = (i: number) => {
    startMusic();
    if (opened === null) { setOpened(i); setBurst(Date.now()); setTimeout(() => setFlipped(new Set([i])), 650); }
    else setFlipped((s) => new Set(s).add(i));
  };
  const bgStyle = customBg
    ? { backgroundImage: `linear-gradient(rgba(60,40,30,.18),rgba(60,40,30,.30)),url(${customBg})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: `radial-gradient(120% 90% at 20% 0%, ${theme.accent}55, transparent 55%),radial-gradient(100% 80% at 90% 100%, ${theme.soft}66, transparent 60%),linear-gradient(160deg,${theme.bg[0]},${theme.bg[1]})` };
  const fg = customBg ? "#fffaf2" : theme.fg, sub = customBg ? "#ffeedd" : theme.sub;
  const hasMusic = !!customAudio || (!!data.music && data.music !== "none");

  return (
    <div className="relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[28px] px-5 pb-6 pt-7 shadow-2xl" style={{ ...bgStyle, color: fg, minHeight: 640 }}>
      <style>{css}</style>
      {hasMusic && (
        <button type="button" onClick={toggleMute} aria-label={muted ? "打开背景音乐" : "静音背景音乐"}
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full shadow-md backdrop-blur"
          style={{ background: theme.dark ? "#ffffff26" : "#ffffffb8", color: fg }}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 18V6l10-2v11" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="15" r="2.5" />
            {muted && <path d="M4 4l16 16" />}
          </svg>
        </button>
      )}
      {petals.map((p, i) => (
        <span key={i} aria-hidden className="ny-anim pointer-events-none absolute top-0 z-0"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.5, borderRadius: "80% 0 80% 0", background: theme.dark ? "#ffe9b8" : theme.soft, opacity: .8, filter: "blur(.3px)", animation: `ny-fall ${p.dur}s linear ${p.delay}s infinite` }} />
      ))}
      {sparkles.map((s, i) => (
        <span key={`s${i}`} aria-hidden className="ny-anim pointer-events-none absolute z-0 text-[10px]"
          style={{ left: `${s.left}%`, top: `${s.top}%`, color: theme.accent, animation: `ny-twinkle ${2.4 + (i % 3)}s ease-in-out ${s.delay}s infinite` }}>✦</span>
      ))}
      {burst > 0 && Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2, d = 90 + (i % 5) * 36;
        return <span key={`${burst}-${i}`} aria-hidden className="ny-anim pointer-events-none absolute left-1/2 top-[44%] z-10 h-2 w-2 rounded-full"
          style={{ background: i % 3 ? theme.accent : theme.soft, ["--x" as string]: `${Math.cos(a) * d}px`, ["--y" as string]: `${Math.sin(a) * d}px`, animation: "ny-burst 1.2s ease-out forwards" }} />;
      })}
      <p className="relative z-10 text-center text-[11px] font-bold tracking-[.45em]" style={{ color: sub }}>HAPPY NEW YEAR · 2027</p>
      <h2 className="relative z-10 mt-2 text-center text-[26px] font-black leading-snug">
        {opened === null ? <>有一份跨年盲盒<br />等你亲手拆开</> : <>致 {data.to}</>}
      </h2>
      <p className="relative z-10 mt-1 text-center text-sm" style={{ color: sub }}>
        {opened === null ? `${theme.name} · 六张卡背，凭直觉选一张` : "其余卡背也点开看看，都是给你的小惊喜"}
      </p>

      <div className="relative z-10 mt-5 grid grid-cols-3 gap-3" style={{ perspective: 900 }}>
        {Array.from({ length: 6 }, (_, i) => {
          const isMain = opened === i, isFlip = flipped.has(i);
          return (
            <button key={i} type="button" onClick={() => pick(i)} aria-label={`拆开第${i + 1}张贺卡盲盒`}
              className="ny-card ny-anim aspect-[3/4.3] w-full cursor-pointer"
              style={{ transform: isFlip ? "rotateY(180deg)" : undefined, ["--r" as string]: `${[-2, 1.5, -1, 2, -1.5, 1][i]}deg`, animation: isFlip ? undefined : `ny-float ${3.4 + i * .35}s ease-in-out ${i * .25}s infinite` }}>
              {/* 卡背：主题图案 */}
              <span className="ny-face border shadow-xl" style={{ borderColor: `${theme.accent}99` }}>
                <FrontScene theme={theme} />
                <span className="absolute inset-1.5 rounded-[18px] border border-dashed" style={{ borderColor: `${theme.accent}88` }} />
                <span className="relative flex h-full flex-col items-center justify-center gap-1.5 px-1">
                  <span className="ny-anim" style={{ animation: `ny-pop .6s ease-out ${i * .08}s both` }}>
                    <ThemeIcon id={theme.id} accent={theme.accent} soft={theme.soft} size={54} />
                  </span>
                  <span className="text-[9px] font-bold tracking-[.28em]" style={{ color: sub }}>{theme.en.toUpperCase()}</span>
                  <span className="ny-anim rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: theme.dark ? "#ffffff2a" : "#ffffffc9", color: theme.fg, animation: "ny-glow 2s ease-in-out infinite" }}>点我拆开</span>
                </span>
                <span aria-hidden className="ny-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/25 blur-md" style={{ animation: `ny-shine ${3.6 + i * .4}s ease-in-out ${i * .5}s infinite` }} />
              </span>
              {/* 卡正面：插画场景 + 文字 */}
              <span className="ny-face ny-back border shadow-xl" style={{ borderColor: `${theme.accent}aa`, color: theme.fg }}>
                <FrontScene theme={theme} />
                <span className="absolute inset-0" style={{ background: theme.dark ? "linear-gradient(rgba(10,10,40,.18),rgba(10,10,40,.42))" : "linear-gradient(rgba(255,255,255,.10),rgba(255,255,255,.55))" }} />
                <span className="relative flex h-full flex-col items-center justify-end gap-1 p-2.5 pb-3 text-center">
                  {isMain ? <>
                    <span className="text-[9px] font-bold tracking-[.35em]" style={{ color: sub }}>YOUR KEYWORD · 2027</span>
                    <span className="text-[30px] font-black leading-tight drop-shadow-sm" style={{ color: theme.accent }}>{data.kw}</span>
                    <span className="rounded-2xl px-2 py-1 text-[11px] font-medium leading-relaxed" style={{ background: theme.dark ? "#141a3d99" : "#ffffffb3" }}>{data.msg}</span>
                    <span className="mt-0.5 text-[11px] font-bold" style={{ color: sub }}>— {data.from || "爱你的人"}</span>
                  </> : <>
                    <ThemeIcon id={theme.id} accent={theme.accent} soft={theme.soft} size={34} />
                    <span className="rounded-2xl px-2 py-1 text-[12px] font-bold leading-relaxed" style={{ background: theme.dark ? "#141a3d99" : "#ffffffb3" }}>{surprises[(i + 5 - (opened ?? 0)) % 5]}</span>
                  </>}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {!data.paid && <p className="pointer-events-none absolute inset-x-0 top-[48%] z-10 -rotate-12 text-center text-2xl font-black tracking-widest opacity-25">预览 ENHE</p>}
      <p className="relative z-10 mt-6 text-center text-xs" style={{ color: sub }}>
        <Link href="/online-tools/newyear-card" className="font-bold underline decoration-dotted underline-offset-4">恩禾 ENHE AI 跨年贺卡</Link>
        {" "}· 也为重要的人做一张
      </p>
    </div>
  );
}
