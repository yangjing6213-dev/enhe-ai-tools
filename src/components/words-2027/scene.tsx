"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Clapperboard, Music2, Pause, Play, RotateCcw } from "lucide-react";
import { defaultLines, defaultLinesEn, featuredSong, featuredTrack, type Letter, type Song } from "@/lib/words-2027/letter";
import FoldText from "./react-bits/FoldText";
import GridMotion from "./react-bits/GridMotion";
import TearTicket from "./react-bits/TearTicket";
import RotatingText, { type RotatingTextRef } from "./react-bits/RotatingText";
import CircularGallery from "./react-bits/CircularGallery";
import ElasticSlider from "./react-bits/ElasticSlider";
import { readSong } from "./files";
import "./scene.css";

function Ticket({ letter, vertical, onOpen, english }: { letter: Letter; english: boolean; vertical: boolean; onOpen: () => void }) {
  return (
    <div className="wl-ticket">
      <TearTicket
        orientation={vertical ? "vertical" : "horizontal"}
        width={vertical ? 432 : 660} height={vertical ? 282 : 302} stubSize={vertical ? 66 : 132}
        rotate={vertical ? -2 : -4} tiltMax={6} border={false} radius={17} holes={vertical ? 25 : 18}
        notch={12} holeSize={7} roughness={1.4} tearAngle={16} resistance={0.2}
        background="#fff5df" color="#322120" stubBackground="#e63250"
        onTear={onOpen} ariaLabel={english ? "Tear off the stub" : "撕开票根"} tornLabel={english ? "Ticket opened" : "已撕开"}
        stub={<div className="wl-stub">
          <span>ADMIT ONE</span>
          <b>{english ? "TEAR" : "撕 开"} {vertical ? <ArrowDown/> : <ArrowRight/>}</b>
          <div className="wl-bars" />
          <span>№ 00520</span>
        </div>}
      >
        <div className="wl-print">
          <div className="wl-cinema"><Clapperboard size={20}/> {english ? "PRIVATE SCREENING" : "私人放映票"} <i/> <span>{english ? "Valid for life" : "有效期：一辈子"}</span></div>
          <div className="wl-headline">
            <div>
              <strong>{english ? "Just for You" : "我特别想"}</strong>
              <div className="wl-title">{english ? "A photo letter" : "对你说的话"}</div>
            </div>
            <figure>
              <div style={{ backgroundImage: 'url("' + letter.photos[letter.coverIndex ?? 0] + '")' }} />
              <svg viewBox="0 0 72 28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M2 21 Q20 12 47 15 Q60 19 69 18 M38 23 C6 -2 35 -1 37 13 C44 -5 62 4 38 23 Z"/>
              </svg>
            </figure>
          </div>
          <div className="wl-credits">
            <span><i>TO</i>{letter.to}</span>
            {letter.from && <span><i>FROM</i>{letter.from}</span>}
          </div>
        </div>
      </TearTicket>
      <div className="wl-cue" aria-hidden="true">
        {english ? (vertical ? "Swipe down or tap the red stub to start" : "Pull right or tap the red stub to start")
          : (vertical ? "上下滑动" : "右拉") + "或轻点红色票根，开始放映"}
      </div>
    </div>
  );
}

function Messages({ letter, onEnd, english }: { letter: Letter; english: boolean; onEnd: () => void }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const rotating = useRef<RotatingTextRef>(null);
  const lines = useMemo(() => english ? letter.lines.map((original, i) =>
    letter.linesEn?.[i]?.trim() || (original === defaultLines[i] ? defaultLinesEn[i] : original)
  ) : letter.lines, [english, letter.lines, letter.linesEn]);
  const line = lines[index];
  // Reserve room for the name, punctuation and highlight padding throughout the reel.
  const units = useMemo(() => {
    const context = document.createElement("canvas").getContext("2d");
    if (context) context.font = '700 100px "Microsoft YaHei", "微软雅黑", sans-serif';
    const width = (s: string) => context ? context.measureText(s).width / 100 : Array.from(s).length;
    return width(letter.to) + Math.max(...lines.map(width)) + 2.2;
  }, [letter.to, lines]);
  const fontSize = "min(60px, 8cqh, " + (92 / units) + "cqw)";
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      if (index === letter.lines.length - 1) onEnd();
      else rotating.current?.next();
    }, Math.max(3100, Array.from(line).length * (english ? 85 : 155) + 900));
    return () => window.clearTimeout(timer);
  }, [paused, line, index, letter.lines.length, onEnd, english]);

  return (
    <div className="wl-words">
      <div className="wl-line" style={{ fontSize }}>
        <span className="wl-dedication">{letter.to}<span className="wl-colon">：</span></span>
        <RotatingText ref={rotating} texts={lines} auto={false} loop={false}
          highlight highlightColor="rgba(244, 63, 94, 0.55)" animatePresenceInitial
          mainClassName="wl-rotate" staggerDuration={0.013} onNext={setIndex} />
      </div>
      <div className="wl-controls">
        <button type="button" onClick={() => setPaused(!paused)} aria-label={english ? (paused ? "Resume slideshow" : "Pause slideshow") : (paused ? "继续放映" : "暂停放映")}>
          {paused ? <Play size={15}/> : <Pause size={15}/>}
        </button>
        <span>{String(index + 1).padStart(2, "0")} / 10</span>
        <div>{letter.lines.map((_, i) => <i key={i} data-lit={i <= index}/>)}</div>
      </div>
    </div>
  );
}

function Memories({ letter, replay, english }: { letter: Letter; english: boolean; replay: () => void }) {
  const [current, setCurrent] = useState(0);
  const [simple, setSimple] = useState(false);
  const fallback = useCallback(() => setSimple(true), []);
  const title = english ? (letter.from ? "Memories from " + letter.from : "Our favorite memories")
    : (letter.from ? "来自 " + letter.from + " 的" : "我们的") + "美好记忆";
  const items = useMemo(() => letter.photos.map((image, i) => ({
    image, alt: (english ? "Memory " : "回忆 ") + (i + 1),
    text: (english && letter.photoCaptionsEn?.[i]?.trim()) || letter.photoCaptions?.[i]?.trim() || "",
  })), [letter.photos, letter.photoCaptions, letter.photoCaptionsEn, english]);
  return (
    <div className="wl-gallery" role="region" aria-label={english ? "Photo album" : "回忆相册"}>
      <h2 aria-label={title}><FoldText text={title}/></h2>
      {simple ? (
        <div className="wl-album" onScroll={e => {
          const rail = e.currentTarget;
          setCurrent(Math.round(rail.scrollLeft / rail.clientWidth));
        }}>
          {items.map(({ image, alt, text }, i) => <figure key={i}>
            <div role="img" aria-label={alt} style={{ backgroundImage: 'url("' + image + '")' }}/>
            {text && <figcaption>{text}</figcaption>}
          </figure>)}
        </div>
      ) : (
        <CircularGallery items={items} bend={3.3} itemAspect={0.82} itemSize={1.24} autoScroll={1.1}
          gap={0.12} wave={0.65} showTitles={items.some(item => item.text)} borderRadius={0.038}
          english={english} textColor="#fff9ed" font={'bold 30px "Microsoft YaHei", "微软雅黑", sans-serif'}
          onActiveChange={setCurrent} onUnavailable={fallback}/>
      )}
      <div className="wl-gallery-foot">
        <span>{String(current + 1).padStart(2, "0")} / 15　{english ? "Swipe" : "左右滑动"}{!simple && (english ? " · Tap to enlarge" : " · 点击看大图")}</span>
        <button type="button" onClick={replay}><RotateCcw size={15} /> {english ? "Replay" : "再看一次"}</button>
      </div>
    </div>
  );
}

type WeChatWindow = Window & {
  WeixinJSBridge?: {
    invoke(method: "getNetworkType", params: object, callback: (result?: { err_msg?: string }) => void): void;
  };
};

function musicSource(song: Song) {
  if (song.src.startsWith("/words-2027/music/")) return song.src;
  // Site policy allows local blobs. Offline letters carry all audio bytes in the file.
  const [header, encoded] = song.src.split(",");
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: header.slice(5, -7) }));
}

// Editor previews can move between the page and a full-screen dialog.
type PlayerSettings = React.RefObject<{ volume: number; paused: boolean }>;

function Player({ song, sample, settings, english, toggle }: {
  song: Song | null; sample: boolean; settings?: PlayerSettings; english: boolean; toggle: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [volume, setVolume] = useState(() => settings?.current.volume ?? 55);
  const [track, setTrack] = useState<Song | null>(null);
  const [status, setStatus] = useState<"paused" | "playing" | "blocked" | "error">("paused");
  const [fileError, setFileError] = useState("");
  // The default song can arrive first via headers, then again with the photos.
  const current = track ?? (song?.src === featuredTrack.src ? featuredTrack : song);

  const play = useCallback(async (audio: HTMLAudioElement) => {
    const source = audio.src;
    try {
      await audio.play();
    } catch (error) {
      if (audio.src !== source || !audio.paused || !audio.autoplay) return;
      const name = error instanceof Error || error instanceof DOMException ? error.name : "";
      setStatus(name === "NotAllowedError" || name === "AbortError" ? "blocked" : "error");
    }
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
    if (settings) settings.current.volume = volume;
  }, [volume, current, settings]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!current || !audio) return;
    const url = musicSource(current);
    const startup = new AbortController();
    const { signal } = startup;
    const start = () => {
      // WebKit may report paused=false for a pending request. Only "playing" confirms it started.
      if (!signal.aborted && audio.autoplay && !audio.error && !document.hidden) void play(audio);
    };
    const wechatReady = () => {
      start();
      // WeChat can inject the bridge before React mounts. Retry when its network is ready.
      const bridge = (window as WeChatWindow).WeixinJSBridge;
      if (!bridge?.invoke || signal.aborted || !audio.autoplay) return;
      try {
        bridge.invoke("getNetworkType", {}, result => {
          if (result?.err_msg === "network_type:offline") return;
          start();
        });
      } catch {
        // Embedded browsers without bridge access still have native playback and touch controls.
      }
    };
    const interact = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".wl-player button:not(.wl-language), .wl-player a")) return;
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      start();
    };

    // Listen before play(): a mobile browser can interrupt startup without rejecting it as blocked.
    const scene = audio.closest(".wl-scene");
    for (const event of ["touchstart", "touchend", "pointerdown", "pointerup", "click", "keydown"]) {
      scene?.addEventListener(event, interact, { capture: true, passive: true, signal });
    }
    audio.addEventListener("playing", () => startup.abort(), { signal });
    audio.addEventListener("canplay", start, { once: true, signal });
    document.addEventListener("visibilitychange", start, { signal });
    document.addEventListener("WeixinJSBridgeReady", wechatReady, { once: true, signal });
    window.addEventListener("online", start, { signal });
    window.addEventListener("pageshow", start, { signal });

    audio.autoplay = !settings?.current.paused;
    audio.src = url;
    wechatReady();
    return () => {
      startup.abort();
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [current, play, settings]);

  return (
    <div className="wl-player">
      <button type="button" className="wl-language" lang={english ? "zh-CN" : "en"}
        onClick={toggle} aria-label={english ? "切换至中文" : "Switch to English"}>
        {english ? "中文" : "EN"}
      </button>
      {current && <audio ref={audioRef} loop preload="auto" onPlaying={() => setStatus("playing")}
        onPause={() => setStatus("paused")} onError={() => setStatus("error")} />}
      {sample && <>
        <input type="file" hidden ref={picker} accept="audio/*" onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            setTrack(await readSong(file, file.name));
            setFileError("");
          } catch (error) { setFileError((error as Error).message); }
        }}/>
        <button type="button" onClick={() => picker.current?.click()} aria-label={english ? "Choose music" : "选择本机音乐"} title={english ? "Use local music" : "换成本机音乐"}>
          <Music2 size={16}/>{!current && (english ? "Add music" : "加音乐")}
        </button>
      </>}
      {current && <>
        <button type="button" aria-label={status === "playing" ? (english ? "Pause music" : "暂停音乐") : (english ? "Play music" : "播放音乐")} title={current.name} onClick={() => {
          const audio = audioRef.current!;
          const shouldPlay = audio.paused;
          if (settings) settings.current.paused = !shouldPlay;
          audio.autoplay = shouldPlay;
          if (shouldPlay) void play(audio);
          else audio.pause();
        }}>{status === "playing" ? <Pause size={16}/> : <Play size={16}/>}</button>
        <ElasticSlider value={volume} onChange={setVolume} valuePosition="none" ariaLabel={english ? "Volume" : "音乐音量"}
          rightIcon={null} thickness={4} activeThickness={8} rangeColor="#fff" />
      </>}
      <div className="wl-player-info">
        {fileError ? <small role="alert">{fileError}</small> :
          status === "error" ? <small role="alert">{english ? "Try a different browser to play music." : "音乐无法播放，请换个浏览器打开"}</small> :
          status === "blocked" && <small role="status">{english ? "Tap to play music" : "轻点画面播放音乐"}</small>}
        {current?.name === featuredSong && <small>
          <a href="https://joshwoodward.bandcamp.com/track/shade" target="_blank" rel="noreferrer">Shade · Josh Woodward</a>
          {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        </small>}
      </div>
    </div>
  );
}

export function LetterScene({ letter, sample = false, settings, english: initialEnglish = false }: {
  letter: Letter | null; sample?: boolean; settings?: PlayerSettings; english?: boolean;
}) {
  const [english, setEnglish] = useState(initialEnglish);
  const [stage, setStage] = useState<"ticket" | "words" | "gallery">("ticket");
  const [vertical, setVertical] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const wallPhotos = useMemo(() => letter?.photos.filter(Boolean), [letter?.photos]);
  const showGallery = useCallback(() => setStage("gallery"), []);
  useEffect(() => { setStage("ticket"); }, [letter?.coverIndex]);
  useEffect(() => {
    const resize = new ResizeObserver(([{ contentRect }]) => {
      // This flag controls the direction of the tear. Both ticket layouts are wide.
      const landscapePhone = contentRect.height <= 520 && contentRect.width < 980 && window.matchMedia("(pointer: coarse)").matches;
      setVertical(contentRect.width < 560 || landscapePhone);
    });
    resize.observe(root.current!);
    return () => resize.disconnect();
  }, []);
  return (
    <div className="wl-scene" ref={root} lang={english ? "en" : "zh-CN"} data-step={letter ? stage : "loading"} data-vertical={vertical}>
      {letter && <div className="wl-wall" aria-hidden>
        <GridMotion items={wallPhotos} rows={vertical ? 5 : 4} aspectRatio={vertical ? 1.09 : 1.31}
          dim={0.23} gap={vertical ? 9 : 14} speed={18} radius={10} angle={-12} spotlight={0.55} fade={0} />
      </div>}
      {letter && <div className="wl-screen" />}
      {letter && <a className="wl-mark" href="https://www.enhe-tech.com.cn/" target="_blank" rel="noopener noreferrer"
        aria-label={english ? "ENHE AI homepage" : "恩禾 ENHE AI 官网"} title={english ? "ENHE AI" : "恩禾 ENHE AI 官网"}
        style={{ backgroundImage: 'url("/words-2027/enhe-logo.png")' }} />}
      <Player song={letter ? letter.song : featuredTrack} sample={sample} settings={settings} english={english} toggle={() => setEnglish(value => !value)}/>
      {letter && stage === "ticket" && <div className="wl-intro">
        <Ticket letter={letter} english={english} vertical={vertical} onOpen={() => setStage("words")}/>
      </div>}
      {letter && stage === "words" && <Messages letter={letter} english={english} onEnd={showGallery} />}
      {letter && stage === "gallery" && (wallPhotos?.length === letter.photos.length
        ? <Memories letter={letter} english={english} replay={() => setStage("ticket")} />
        : <div className="wl-words" role="status">{english ? "Loading your memories…" : "正在装入回忆…"}</div>)}
    </div>
  );
}
