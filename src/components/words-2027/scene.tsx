"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Clapperboard, Music2, Pause, Play, RotateCcw } from "lucide-react";
import { featuredSong, type Letter, type Song } from "@/lib/words-2027/letter";
import GridMotion from "./react-bits/GridMotion";
import TearTicket from "./react-bits/TearTicket";
import RotatingText, { type RotatingTextRef } from "./react-bits/RotatingText";
import CircularGallery from "./react-bits/CircularGallery";
import ElasticSlider from "./react-bits/ElasticSlider";
import { readSong } from "./files";
import "./scene.css";

function Ticket({ letter, vertical, onOpen }: { letter: Letter; vertical: boolean; onOpen: () => void }) {
  return (
    <div className="wl-ticket">
      <TearTicket
        orientation={vertical ? "vertical" : "horizontal"}
        width={vertical ? 432 : 660} height={vertical ? 282 : 302} stubSize={vertical ? 66 : 132}
        rotate={vertical ? -2 : -4} tiltMax={6} border={false} radius={17} holes={vertical ? 25 : 18}
        notch={12} holeSize={7} roughness={1.4} tearAngle={16} resistance={0.2}
        background="#fff5df" color="#322120" stubBackground="#e63250"
        onTear={onOpen} ariaLabel="撕开票根"
        stub={<div className="wl-stub">
          <span>ADMIT ONE</span>
          <b>撕 开 {vertical ? <ArrowDown/> : <ArrowRight/>}</b>
          <div className="wl-bars" />
          <span>№ 01012027</span>
        </div>}
      >
        <div className="wl-print">
          <div className="wl-cinema"><Clapperboard size={20}/> 私人放映票 <i/> <span>01 JAN 2027</span></div>
          <div className="wl-headline">
            <div>
              <strong>2027</strong>
              <div className="wl-title">想对你说的话</div>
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
      <div className="wl-cue" aria-hidden="true">{vertical ? "上下滑动" : "右拉"}或轻点红色票根，开始放映</div>
    </div>
  );
}

function Messages({ letter, onEnd }: { letter: Letter; onEnd: () => void }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const rotating = useRef<RotatingTextRef>(null);
  const line = letter.lines[index];
  // Reserve room for the name, punctuation and highlight padding throughout the reel.
  const longest = Math.max(...letter.lines.map(text => Array.from(text).length));
  const units = Array.from(letter.to).length + longest + 2.2;
  const fontSize = "min(60px, 8cqh, " + (92 / units) + "cqw)";
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      if (index === letter.lines.length - 1) onEnd();
      else rotating.current?.next();
    }, Math.max(3100, Array.from(line).length * 155 + 900));
    return () => window.clearTimeout(timer);
  }, [paused, line, index, letter.lines.length, onEnd]);

  return (
    <div className="wl-words">
      <div className="wl-line" style={{ fontSize }}>
        <span className="wl-dedication">{letter.to}：</span>
        <RotatingText ref={rotating} texts={letter.lines} auto={false} loop={false}
          highlight highlightColor="rgba(244, 63, 94, 0.55)" animatePresenceInitial
          mainClassName="wl-rotate" staggerDuration={0.013} onNext={setIndex} />
      </div>
      <div className="wl-controls">
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "继续放映" : "暂停放映"}>
          {paused ? <Play size={15}/> : <Pause size={15}/>}
        </button>
        <span>{String(index + 1).padStart(2, "0")} / 10</span>
        <div>{letter.lines.map((_, i) => <i key={i} data-lit={i <= index}/>)}</div>
      </div>
    </div>
  );
}

function Memories({ letter, replay }: { letter: Letter; replay: () => void }) {
  const [current, setCurrent] = useState(0);
  const [simple, setSimple] = useState(false);
  const fallback = useCallback(() => setSimple(true), []);
  const items = useMemo(() => letter.photos.map((image, i) => ({ image, alt: "回忆 " + (i + 1) })), [letter.photos]);
  return (
    <div className="wl-gallery" role="region" aria-label="回忆相册">
      <h2>{letter.from ? "来自 " + letter.from + " 的" : "我们的"}美好记忆</h2>
      {simple ? (
        <div className="wl-album" onScroll={e => {
          const rail = e.currentTarget;
          setCurrent(Math.round(rail.scrollLeft / rail.clientWidth));
        }}>
          {items.map(({ image, alt }) => <div role="img" key={alt} aria-label={alt} style={{ backgroundImage: 'url("' + image + '")' }}/>)}
        </div>
      ) : (
        <CircularGallery items={items} bend={3.3} itemAspect={0.82} itemSize={1.24} autoScroll={1.1}
          gap={0.12} wave={0.65} showTitles={false} borderRadius={0.038}
          onActiveChange={setCurrent} onUnavailable={fallback}/>
      )}
      <div className="wl-gallery-foot">
        <span>{String(current + 1).padStart(2, "0")} / 15　左右滑动{!simple && " · 点击看大图"}</span>
        <button type="button" onClick={replay}><RotateCcw size={15} /> 再看一次</button>
      </div>
    </div>
  );
}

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

function Player({ song, sample, settings }: { song: Song | null; sample: boolean; settings?: PlayerSettings }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [volume, setVolume] = useState(() => settings?.current.volume ?? 55);
  const [track, setTrack] = useState<Song | null>(null);
  const [status, setStatus] = useState<"paused" | "playing" | "blocked" | "error">("paused");
  const [fileError, setFileError] = useState("");
  const current = track ?? song;

  const play = useCallback((audio: HTMLAudioElement) => {
    const source = audio.src;
    void audio.play().catch(error => {
      if (audio.src !== source || error.name === "AbortError") return;
      setStatus(error.name === "NotAllowedError" ? "blocked" : "error");
    });
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
    if (settings) settings.current.volume = volume;
  }, [volume, current, settings]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!current || !audio) return;
    const url = musicSource(current);
    audio.autoplay = !settings?.current.paused;
    audio.src = url;
    if (audio.autoplay) play(audio);
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [current, play, settings]);

  useEffect(() => {
    // Retry a browser-blocked start on a real interaction, never after a deliberate pause.
    const audio = audioRef.current;
    const scene = audio?.closest<HTMLElement>(".wl-scene");
    if (status !== "blocked" || !audio || !scene) return;
    const start = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".wl-player button, .wl-player a")) return;
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      if (audio.paused) play(audio);
    };
    scene.addEventListener("pointerup", start, true);
    scene.addEventListener("click", start, true);
    scene.addEventListener("keydown", start, true);
    return () => {
      scene.removeEventListener("pointerup", start, true);
      scene.removeEventListener("click", start, true);
      scene.removeEventListener("keydown", start, true);
    };
  }, [status, play, current]);

  if (!current && !sample) return null;
  return (
    <div className="wl-player">
      <audio ref={audioRef} loop preload="auto" onPlaying={() => setStatus("playing")}
        onPause={() => setStatus("paused")} onError={() => setStatus("error")} />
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
        <button type="button" onClick={() => picker.current?.click()} aria-label="选择本机音乐" title="换成本机音乐">
          <Music2 size={16}/>{!current && "加音乐"}
        </button>
      </>}
      {current && <>
        <button type="button" aria-label={status === "playing" ? "暂停音乐" : "播放音乐"} title={current.name} onClick={() => {
          const audio = audioRef.current!;
          if (settings) settings.current.paused = !audio.paused;
          if (audio.paused) play(audio);
          else {
            audio.autoplay = false;
            audio.pause();
          }
        }}>{status === "playing" ? <Pause size={16}/> : <Play size={16}/>}</button>
        <ElasticSlider value={volume} onChange={setVolume} valuePosition="none" ariaLabel="音乐音量"
          rightIcon={null} thickness={4} activeThickness={8} rangeColor="#fff" />
      </>}
      <div className="wl-player-info">
        {fileError ? <small role="alert">{fileError}</small> :
          status === "error" ? <small role="alert">音乐无法播放，请换个浏览器打开</small> :
          status === "blocked" && <small role="status">轻点画面播放音乐</small>}
        {current?.name === featuredSong && <small>
          <a href="https://joshwoodward.bandcamp.com/track/shade" target="_blank" rel="noreferrer">Shade · Josh Woodward</a>
          {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        </small>}
      </div>
    </div>
  );
}

export function LetterScene({ letter, sample = false, settings }: {
  letter: Letter; sample?: boolean; settings?: PlayerSettings;
}) {
  const [stage, setStage] = useState<"ticket" | "words" | "gallery">("ticket");
  const [vertical, setVertical] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const showGallery = useCallback(() => setStage("gallery"), []);
  useEffect(() => { setStage("ticket"); }, [letter.coverIndex]);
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
    <div className="wl-scene" ref={root} data-step={stage} data-vertical={vertical}>
      <div className="wl-wall" aria-hidden>
        <GridMotion items={letter.photos} rows={vertical ? 5 : 4} aspectRatio={vertical ? 1.09 : 1.31}
          dim={0.23} gap={vertical ? 9 : 14} speed={18} radius={10} angle={-12} spotlight={0.55} fade={0} />
      </div>
      <div className="wl-screen" />
      <a className="wl-mark" href="https://www.enhe-tech.com.cn/" target="_blank" rel="noopener noreferrer"
        aria-label="恩禾 ENHE AI 官网" title="恩禾 ENHE AI 官网"
        style={{ backgroundImage: 'url("/words-2027/enhe-logo.png")' }} />
      <Player song={letter.song} sample={sample} settings={settings}/>
      {stage === "ticket" && <div className="wl-intro">
        <Ticket letter={letter} vertical={vertical} onOpen={() => setStage("words")}/>
      </div>}
      {stage === "words" && <Messages letter={letter} onEnd={showGallery} />}
      {stage === "gallery" && <Memories letter={letter} replay={() => setStage("ticket")} />}
    </div>
  );
}
