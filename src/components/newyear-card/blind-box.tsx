"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SURPRISES, themeFor, type SharePayload } from "@/lib/newyear-card";
import { ThemeIcon } from "./theme-art";
import { HealingMusic } from "./music";

const css = `
@keyframes ny-float{0%,100%{transform:translateY(0) rotate(var(--r))}50%{transform:translateY(-7px) rotate(var(--r))}}
@keyframes ny-burst{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--x),var(--y)) scale(.2);opacity:0}}
@keyframes ny-fall{0%{transform:translateY(-6vh) rotate(0);opacity:0}12%{opacity:.9}100%{transform:translateY(108vh) rotate(300deg);opacity:0}}
@keyframes ny-glow{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes ny-shine{0%{transform:translateX(-160%) skewX(-18deg)}100%{transform:translateX(320%) skewX(-18deg)}}
@keyframes ny-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
@keyframes ny-twinkle{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.3)}}
@keyframes ny-zoom{0%{transform:scale(.45) translateY(60px);opacity:0}60%{opacity:1}100%{transform:scale(1) translateY(0);opacity:1}}
@keyframes ny-halo{0%,100%{opacity:.45;transform:translate(-50%,-50%) scale(1)}50%{opacity:.9;transform:translate(-50%,-50%) scale(1.12)}}
@keyframes ny-rise{0%{transform:translateY(14px);opacity:0}100%{transform:translateY(0);opacity:1}}
.ny-card{transition:transform 1.1s cubic-bezier(.25,.9,.3,1.05);transform-style:preserve-3d;position:relative;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.ny-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:24px;overflow:hidden}
.ny-back{transform:rotateY(180deg)}
.ny-text{text-shadow:0 1px 10px rgba(0,0,0,.35),0 0 2px rgba(0,0,0,.25)}
.ny-text-light{text-shadow:0 1px 10px rgba(255,255,255,.85),0 0 3px rgba(255,255,255,.7)}
@media (prefers-reduced-motion:reduce){.ny-anim{animation:none!important}.ny-card{transition:none}}
`;

export function BlindBox({ data, customBg, customAudio, fullscreen = false }: { data: SharePayload; customBg?: string | null; customAudio?: string | null; fullscreen?: boolean }) {
  const theme = themeFor(data);
  const [opened, setOpened] = useState<number | null>(null);
  const [view, setView] = useState<number | null>(null);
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
    left: (i * 37) % 100, delay: (i % 9) * 0.9, dur: 8 + (i % 5), size: 5 + (i % 4) * 2,
  })), []);
  const sparkles = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: (i * 53) % 96, top: (i * 37) % 90, delay: (i % 6) * 0.5,
  })), []);
  useEffect(() => () => { musicRef.current?.stop(); audioRef.current?.pause(); }, []);
  useEffect(() => { setOpened(null); setView(null); setFlipped(new Set()); }, [data.theme, data.music, customAudio]);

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
    if (opened === null) setOpened(i);
    setView(i);
    setBurst(Date.now());
    if (!flipped.has(i)) setTimeout(() => setFlipped((s) => new Set(s).add(i)), 520);
  };
  // 背景图 base64 内嵌按主题拆 chunk 懒加载（push-files 不接受二进制文件）
  const [themeBg, setThemeBg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setThemeBg(null);
    import(`./bg/${theme.id}`).then((m) => { if (live) setThemeBg(m.bg); }).catch(() => {});
    return () => { live = false; };
  }, [theme.id]);
  const bgImg = customBg ?? themeBg;
  const bgCss = bgImg ? `url(${bgImg})` : `linear-gradient(160deg, ${theme.bg[0]}, ${theme.bg[1]})`;
  const fg = customBg ? "#fffaf2" : theme.fg, sub = customBg ? "#ffeedd" : theme.sub;
  const dark = customBg ? true : theme.dark;
  const hasMusic = !!customAudio || (!!data.music && data.music !== "none");
  const textCls = dark ? "ny-text" : "ny-text-light";
  const cardPos = ["18% 12%", "82% 8%", "50% 30%", "15% 72%", "85% 78%", "50% 92%"];

  const faceBg = (i: number, front: boolean) => (
    <>
      <span aria-hidden className="absolute inset-0" style={{
        backgroundImage: bgCss, backgroundSize: "cover", backgroundPosition: cardPos[i],
        opacity: front ? 0.92 : 0.88, transform: "scale(1.06)",
      }} />
      <span aria-hidden className="absolute inset-0" style={{
        background: dark
          ? `linear-gradient(165deg, rgba(16,18,54,.30), rgba(16,18,54,${front ? .52 : .38}) 78%)`
          : `linear-gradient(165deg, rgba(255,255,255,.34), rgba(255,255,255,${front ? .30 : .20}) 78%)`,
        backdropFilter: "blur(1.5px)", WebkitBackdropFilter: "blur(1.5px)",
      }} />
      <span aria-hidden className="absolute inset-0 rounded-[24px]" style={{ boxShadow: `inset 0 0 0 1px ${theme.accent}88, inset 0 1px 0 rgba(255,255,255,.55)` }} />
    </>
  );

  const cardContent = (i: number, big: boolean) => {
    const isMain = opened === i;
    return isMain ? (
      <>
        <span className={`${textCls} font-bold tracking-[.4em] ${big ? "text-[11px]" : "text-[8px]"}`} style={{ color: sub }}>YOUR KEYWORD · 2027</span>
        <span className={`${textCls} font-black leading-tight ${big ? "text-[64px]" : "text-[26px]"}`} style={{ color: theme.accent }}>{data.kw}</span>
        <span className={`${textCls} font-medium leading-relaxed ${big ? "max-w-[280px] text-[17px]" : "text-[10px]"}`} style={{ color: fg }}>{data.msg}</span>
        <span className={`${textCls} font-bold ${big ? "mt-1 text-[15px]" : "text-[10px]"}`} style={{ color: sub }}>— {data.from || "爱你的人"}</span>
      </>
    ) : (
      <>
        <ThemeIcon id={theme.id} accent={theme.accent} soft={theme.soft} size={big ? 72 : 30} />
        <span className={`${textCls} font-bold leading-relaxed ${big ? "max-w-[260px] text-[22px]" : "text-[11px]"}`} style={{ color: fg }}>
          {surprises[(i + 5 - (opened ?? 0)) % 5]}
        </span>
      </>
    );
  };

  return (
    <div className={fullscreen
      ? "relative flex min-h-[100dvh] w-full flex-col overflow-hidden"
      : "relative mx-auto flex w-full max-w-[420px] flex-col overflow-hidden rounded-[28px] shadow-2xl"}
      style={{
        color: fg, minHeight: fullscreen ? undefined : 640,
        backgroundImage: `linear-gradient(${dark ? "rgba(12,14,46,.34),rgba(12,14,46,.55)" : "rgba(255,255,255,.20),rgba(255,255,255,.34)"}),${bgCss}`,
        backgroundSize: "cover", backgroundPosition: "center",
        paddingTop: "max(1.75rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1.25rem, env(safe-area-inset-left))",
        paddingRight: "max(1.25rem, env(safe-area-inset-right))",
      }}>
      <style>{css}</style>
      {hasMusic && (
        <button type="button" onClick={toggleMute} aria-label={muted ? "打开背景音乐" : "静音背景音乐"}
          className="absolute right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full shadow-md backdrop-blur"
          style={{ top: "max(1rem, env(safe-area-inset-top))", background: dark ? "#ffffff26" : "#ffffffb8", color: fg, WebkitTapHighlightColor: "transparent" }}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 18V6l10-2v11" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="15" r="2.5" />
            {muted && <path d="M4 4l16 16" />}
          </svg>
        </button>
      )}
      {petals.map((p, i) => (
        <span key={i} aria-hidden className="ny-anim pointer-events-none absolute top-0 z-0"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.5, borderRadius: "80% 0 80% 0", background: dark ? "#ffe9b8" : theme.soft, opacity: .8, filter: "blur(.3px)", animation: `ny-fall ${p.dur}s linear ${p.delay}s infinite` }} />
      ))}
      {sparkles.map((s, i) => (
        <span key={`s${i}`} aria-hidden className="ny-anim pointer-events-none absolute z-0 text-[11px]"
          style={{ left: `${s.left}%`, top: `${s.top}%`, color: theme.accent, animation: `ny-twinkle ${2.4 + (i % 3)}s ease-in-out ${s.delay}s infinite` }}>✦</span>
      ))}

      <div className="relative z-10 mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center">
        <p className={`${textCls} text-center text-[11px] font-bold tracking-[.45em]`} style={{ color: sub }}>HAPPY NEW YEAR · 2027</p>
        <h2 className={`${textCls} mt-2 text-center text-[27px] font-black leading-snug`}>
          {opened === null ? <>有一份跨年盲盒<br />等你亲手拆开</> : <>致 {data.to}</>}
        </h2>
        <p className={`${textCls} mt-1 text-center text-sm`} style={{ color: sub }}>
          {opened === null ? `${theme.name} · 六张卡背，凭直觉选一张` : flipped.size >= 6 ? "六张都拆开啦，新年快乐" : "其余卡背也点开看看，都是给你的小惊喜"}
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3" style={{ perspective: 1000 }}>
          {Array.from({ length: 6 }, (_, i) => {
            const isFlip = flipped.has(i);
            return (
              <button key={i} type="button" onClick={() => pick(i)} aria-label={`拆开第${i + 1}张贺卡盲盒`}
                className="ny-card ny-anim aspect-[3/4.3] w-full cursor-pointer"
                style={{ transform: isFlip ? "rotateY(180deg)" : undefined, ["--r" as string]: `${[-2, 1.5, -1, 2, -1.5, 1][i]}deg`, animation: isFlip ? undefined : `ny-float ${3.4 + i * .35}s ease-in-out ${i * .25}s infinite` }}>
                <span className="ny-face shadow-xl">
                  {faceBg(i, false)}
                  <span className="absolute inset-1.5 rounded-[19px] border border-dashed" style={{ borderColor: `${theme.accent}99` }} />
                  <span className="relative flex h-full flex-col items-center justify-center gap-1.5 px-1">
                    <span className="ny-anim" style={{ animation: `ny-pop .6s ease-out ${i * .08}s both` }}>
                      <ThemeIcon id={theme.id} accent={theme.accent} soft={theme.soft} size={54} />
                    </span>
                    <span className={`${textCls} text-[9px] font-bold tracking-[.28em]`} style={{ color: sub }}>{theme.en.toUpperCase()}</span>
                    <span className={`${textCls} ny-anim text-[11px] font-black`} style={{ color: fg, animation: "ny-glow 2s ease-in-out infinite" }}>点我拆开</span>
                  </span>
                  <span aria-hidden className="ny-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/25 blur-md" style={{ animation: `ny-shine ${3.6 + i * .4}s ease-in-out ${i * .5}s infinite` }} />
                </span>
                <span className="ny-face ny-back shadow-xl">
                  {faceBg(i, true)}
                  <span className="relative flex h-full flex-col items-center justify-center gap-1 p-2.5 text-center">
                    {cardContent(i, false)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {!data.paid && <p className="pointer-events-none absolute inset-x-0 top-[52%] z-10 -rotate-12 text-center text-2xl font-black tracking-widest opacity-25">预览 ENHE</p>}
        <p className={`${textCls} mt-7 text-center text-xs`} style={{ color: sub }}>
          <Link href="/online-tools/newyear-card" className="font-bold underline decoration-dotted underline-offset-4">恩禾 ENHE AI 跨年贺卡</Link>
          {" "}· 也为重要的人做一张
        </p>
      </div>

      {view !== null && (
        <div className={`${fullscreen ? "fixed" : "absolute"} inset-0 z-40 flex flex-col items-center justify-center overflow-hidden`}
          style={{
            backgroundImage: `linear-gradient(${dark ? "rgba(10,12,42,.55),rgba(10,12,42,.72)" : "rgba(255,255,255,.38),rgba(255,255,255,.52)"}),${bgCss}`,
            backgroundSize: "cover", backgroundPosition: "center",
            paddingTop: "max(1rem, env(safe-area-inset-top))", paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
          }}
          role="dialog" aria-label="贺卡全屏展示">
          <span aria-hidden className="ny-anim pointer-events-none absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] rounded-full blur-3xl"
            style={{ background: `radial-gradient(circle, ${theme.accent}66, transparent 65%)`, animation: "ny-halo 2.6s ease-in-out infinite" }} />
          {burst > 0 && Array.from({ length: 48 }, (_, i) => {
            const a = (i / 48) * Math.PI * 2, d = 130 + (i % 5) * 52;
            return <span key={`${burst}-${i}`} aria-hidden className="ny-anim pointer-events-none absolute left-1/2 top-1/2 z-10 h-2 w-2 rounded-full"
              style={{ background: i % 3 ? theme.accent : theme.soft, ["--x" as string]: `${Math.cos(a) * d}px`, ["--y" as string]: `${Math.sin(a) * d}px`, animation: "ny-burst 1.4s ease-out forwards" }} />;
          })}
          <div className="ny-anim relative" style={{ perspective: 1400, animation: "ny-zoom .65s cubic-bezier(.2,.9,.3,1.1) both" }}>
            <div className="ny-card aspect-[3/4.3] w-[min(86vw,380px)]"
              style={{ transform: flipped.has(view) ? "rotateY(180deg)" : undefined, maxHeight: "72dvh" }}>
              <span className="ny-face shadow-2xl">
                {faceBg(view, false)}
                <span className="absolute inset-2.5 rounded-[19px] border border-dashed" style={{ borderColor: `${theme.accent}99` }} />
                <span className="relative flex h-full flex-col items-center justify-center gap-3 px-4">
                  <ThemeIcon id={theme.id} accent={theme.accent} soft={theme.soft} size={110} />
                  <span className={`${textCls} text-[11px] font-bold tracking-[.35em]`} style={{ color: sub }}>{theme.en.toUpperCase()}</span>
                </span>
                <span aria-hidden className="ny-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/30 blur-md" style={{ animation: "ny-shine 1.6s ease-in-out .2s both" }} />
              </span>
              <span className="ny-face ny-back shadow-2xl">
                {faceBg(view, true)}
                <span className="relative flex h-full flex-col items-center justify-center gap-2.5 p-6 text-center">
                  {cardContent(view, true)}
                </span>
                <span aria-hidden className="ny-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/25 blur-md" style={{ animation: "ny-shine 1.8s ease-in-out 1s both" }} />
              </span>
            </div>
          </div>
          <p className={`${textCls} ny-anim relative z-10 mt-5 text-sm font-bold`} style={{ color: sub, animation: "ny-rise .6s ease-out .9s both" }}>
            {opened === view ? `致 ${data.to} · 2027` : "给你的小惊喜"}
          </p>
          <button type="button" onClick={() => setView(null)}
            className="ny-anim relative z-10 mt-4 min-h-11 rounded-full px-6 py-2.5 text-sm font-black shadow-lg backdrop-blur"
            style={{ background: dark ? "#ffffff2e" : "#ffffffc9", color: fg, animation: "ny-rise .6s ease-out 1s both", WebkitTapHighlightColor: "transparent", touchAction: "manipulation" }}>
            ← 返回看其他卡
          </button>
        </div>
      )}
    </div>
  );
}
