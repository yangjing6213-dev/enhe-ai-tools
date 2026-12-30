"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import GridMotion from "@/components/GridMotion";
import TearTicket from "@/components/TearTicket";
import RotatingText from "@/components/RotatingText";
import CircularGallery from "@/components/CircularGallery";
import ElasticSlider from "@/components/ElasticSlider";
import { NEWYEAR_MUSIC, defaultLines, themeFor, type NewYearMusicId, type SharePayload } from "@/lib/newyear-card";
import { HealingMusic } from "./music";

/**
 * 跨年贺卡动效体验（React Bits 组件，MIT + Commons Clause，源码经官方 shadcn registry 获取）：
 * 1 GridMotion 照片墙背景（上传的15张照片） 2 TearTicket 撕票 3 RotatingText 10句想说的话
 * 4 CircularGallery 环形画廊（15张照片） + ElasticSlider 音乐播放器音量，5首原创合成英文治愈歌循环。
 */
type Stage = "ticket" | "words" | "gallery";
const SONG_IDS = NEWYEAR_MUSIC.filter((m) => m.id !== "none").map((m) => m.id);

function placeholder(i: number, a: string, b: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='750'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='600' height='750' fill='url(#g)'/><text x='300' y='385' font-size='90' text-anchor='middle' fill='rgba(255,255,255,.85)'>✦</text><text x='300' y='460' font-size='34' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='rgba(255,255,255,.9)'>2027 · ${i + 1}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function CardExperience({ data, photos: localPhotos, customAudio, fullscreen = false }: {
  data: SharePayload; photos?: string[]; customAudio?: string | null; fullscreen?: boolean;
}) {
  const theme = themeFor(data);
  const photos = useMemo(() => {
    const list = (localPhotos?.length ? localPhotos : data.photos ?? []).slice(0, 15);
    return list.length ? list : Array.from({ length: 15 }, (_, i) => placeholder(i, theme.bg[0], theme.accent));
  }, [localPhotos, data.photos, theme]);
  const lines = useMemo(() => (data.lines?.length ? data.lines : defaultLines("friend", data.kw)).slice(0, 10), [data.lines, data.kw]);
  const [stage, setStage] = useState<Stage>("ticket");
  const [torn, setTorn] = useState(false);
  const [song, setSong] = useState<NewYearMusicId>(data.music && data.music !== "none" ? data.music : "warm-hug");
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(80);
  const [vw, setVw] = useState(380);
  const musicRef = useRef<HealingMusic | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    on(); window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => () => { musicRef.current?.stop(); audioRef.current?.pause(); if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const linesKey = lines.join("|");
  useEffect(() => { setStage("ticket"); setTorn(false); }, [data.to, data.kw, linesKey]);

  const startMusic = useCallback((id: NewYearMusicId = song) => {
    if (customAudio) {
      if (!audioRef.current) { audioRef.current = new Audio(customAudio); audioRef.current.loop = true; }
      audioRef.current.volume = volume / 100;
      void audioRef.current.play().then(() => setPlaying(true)).catch(() => {});
      return;
    }
    if (!musicRef.current) musicRef.current = new HealingMusic();
    musicRef.current.setVolume(volume / 100);
    musicRef.current.start(id); // 5首原创合成英文治愈歌，循环播放
    setPlaying(true);
  }, [customAudio, song, volume]);

  const togglePlay = () => {
    if (playing) { musicRef.current?.stop(); audioRef.current?.pause(); setPlaying(false); }
    else startMusic();
  };
  const nextSong = () => {
    const next = SONG_IDS[(SONG_IDS.indexOf(song) + 1) % SONG_IDS.length];
    setSong(next);
    if (playing && !customAudio) startMusic(next);
  };
  const onVolume = (v: number) => {
    setVolume(v);
    musicRef.current?.setVolume(v / 100);
    if (audioRef.current) audioRef.current.volume = v / 100;
  };
  const onTear = () => {
    setTorn(true);
    startMusic();
    timerRef.current = setTimeout(() => setStage("words"), 900);
  };
  const onWordNext = (index: number) => {
    if (index >= lines.length - 1) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setStage("gallery"), 2400); // 最后一句播完进画廊
    }
  };
  const replay = () => { setTorn(false); setStage("ticket"); };
  const songName = customAudio ? "My Song · 我的音乐" : NEWYEAR_MUSIC.find((m) => m.id === song)?.en ?? "";
  const ticketW = Math.min(360, vw - 40);

  return (
    <div className={fullscreen ? "relative flex min-h-[100dvh] w-full flex-col overflow-hidden" : "relative mx-auto flex w-full max-w-[440px] flex-col overflow-hidden rounded-[28px] shadow-2xl"}
      style={{ minHeight: fullscreen ? undefined : 680, color: theme.fg, background: `linear-gradient(165deg,${theme.bg[0]},${theme.bg[1]})` }}>
      {/* 动效1：GridMotion 照片墙背景 */}
      <div aria-hidden className="absolute inset-0 opacity-45">
        <GridMotion items={photos.map((src) => ({ src, alt: "" }))} rows={4} angle={-8} speed={0.6} dim={0.25} theme="light" />
      </div>
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(255,250,242,.72),rgba(255,250,242,.45) 45%,rgba(255,250,242,.82))" }} />

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 pb-28 pt-10 text-center"
        style={{ paddingTop: "max(2.5rem, env(safe-area-inset-top))" }}>
        <p className="text-[11px] font-bold tracking-[.45em]" style={{ color: theme.sub }}>HAPPY NEW YEAR · 2027</p>

        {stage === "ticket" && (
          <>
            <h2 className="mt-2 text-[28px] font-black leading-snug">有一张跨年票<br />等你亲手撕开</h2>
            <p className="mb-5 mt-1 text-sm" style={{ color: theme.sub }}>沿虚线慢慢撕，惊喜在里面</p>
            <TearTicket orientation="vertical" width={ticketW} height={Math.round(ticketW * 1.45)} stubSize={120}
              torn={torn} onTear={onTear} background="#fffaf2" stubBackground={theme.card[1]} color={theme.fg}
              ariaLabel="撕开跨年贺卡票根"
              stub={<div className="flex h-full flex-col items-center justify-center gap-1 px-3 text-center">
                <span className="text-[10px] font-bold tracking-[.35em]" style={{ color: theme.sub }}>TEAR HERE · 沿此撕开</span>
                <span className="text-base font-black" style={{ color: theme.accent }}>✂ 撕开有惊喜</span>
              </div>}>
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <span className="text-[10px] font-bold tracking-[.4em]" style={{ color: theme.sub }}>ENHE NEW YEAR TICKET</span>
                <span className="text-4xl">🎟️</span>
                <span className="text-2xl font-black">致 {data.to}</span>
                <span className="text-sm" style={{ color: theme.sub }}>2027 年度关键词 · {data.kw}</span>
                <span className="mt-1 rounded-full px-4 py-1.5 text-xs font-bold text-white" style={{ background: theme.accent }}>{theme.name} · {theme.en}</span>
              </div>
            </TearTicket>
            <button type="button" onClick={onTear} className="mt-4 min-h-11 rounded-full bg-white/80 px-5 py-2 text-sm font-bold shadow backdrop-blur">撕不动？点这里打开</button>
          </>
        )}

        {stage === "words" && (
          <div className="flex w-full flex-1 flex-col items-center justify-center">
            <p className="text-sm font-bold tracking-[.3em]" style={{ color: theme.sub }}>想说的话 · {lines.length} 句</p>
            <div className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-3 font-black leading-tight"
              style={{ fontSize: "clamp(30px, 9vw, 52px)" }}>
              <span>送给谁</span>
              <span className="rounded-2xl px-3 py-1 text-white" style={{ background: "#f43f5e" }}>{data.to}</span>
            </div>
            <div className="mt-8 flex min-h-[180px] w-full items-center justify-center font-black leading-snug"
              style={{ fontSize: "clamp(26px, 7.5vw, 44px)" }}>
              <RotatingText texts={lines} effect="slide" direction="up" highlight highlightColor="#f43f5e"
                rotationInterval={2200} staggerDuration={0.025} staggerFrom="last" splitBy="characters"
                loop={false} auto pauseOnHover={false} onNext={onWordNext}
                mainClassName="justify-center text-center" elementLevelClassName="rounded-2xl px-2" />
            </div>
            <button type="button" onClick={() => setStage("gallery")} className="mt-6 min-h-11 rounded-full bg-white/80 px-5 py-2 text-sm font-bold shadow backdrop-blur">跳过 · 看照片画廊 →</button>
          </div>
        )}

        {stage === "gallery" && (
          <div className="flex w-full flex-1 flex-col items-center justify-center">
            <h2 className="text-[26px] font-black">致 {data.to} · {data.kw}</h2>
            <p className="mt-1 max-w-[320px] text-sm" style={{ color: theme.sub }}>{data.msg}</p>
            <div className="mt-2 h-[46dvh] min-h-[300px] w-full">
              <CircularGallery items={photos.map((image, i) => ({ image, text: `2027 · ${i + 1}`, alt: `跨年照片 ${i + 1}` }))}
                bend={3} textColor={theme.fg} borderRadius={0.06} scrollSpeed={2} autoScroll={0.6} openOnClick />
            </div>
            <p className="text-sm font-bold" style={{ color: theme.sub }}>— {data.from || "爱你的人"} · 拖动看看每一张</p>
            <button type="button" onClick={replay} className="mt-3 min-h-11 rounded-full bg-white/80 px-5 py-2 text-sm font-bold shadow backdrop-blur">↺ 再撕一次</button>
          </div>
        )}

        {!data.paid && <p className="pointer-events-none absolute inset-x-0 top-[54%] z-10 -rotate-12 text-center text-2xl font-black tracking-widest opacity-25">预览 ENHE</p>}
        <p className="mt-6 text-xs" style={{ color: theme.sub }}>
          <Link href="/online-tools/newyear-card" className="font-bold underline decoration-dotted underline-offset-4">恩禾 ENHE AI 跨年贺卡</Link> · 也为重要的人做一张
        </p>
      </div>

      {/* 背景音乐播放器：ElasticSlider 音量 + 5首英文治愈歌循环 */}
      <div className="absolute inset-x-3 z-20 flex items-center gap-2 rounded-full bg-white/85 py-2 pl-2 pr-4 shadow-xl backdrop-blur"
        style={{ bottom: "max(.85rem, env(safe-area-inset-bottom))", color: theme.fg }}>
        <button type="button" onClick={togglePlay} aria-label={playing ? "暂停背景音乐" : "播放背景音乐"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow" style={{ background: "#f43f5e" }}>
          {playing ? "❚❚" : "▶"}
        </button>
        <div className="min-w-0 shrink">
          <p className="truncate text-xs font-black">♪ {songName}</p>
          <p className="text-[10px]" style={{ color: theme.sub }}>Healing English · 循环播放</p>
        </div>
        <div className="min-w-[90px] flex-1">
          <ElasticSlider value={volume} startingValue={0} maxValue={100} onChange={onVolume}
            valuePosition="none" ariaLabel="背景音乐音量" />
        </div>
        <button type="button" onClick={nextSong} aria-label="下一首" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-base font-black">⏭</button>
      </div>
    </div>
  );
}
