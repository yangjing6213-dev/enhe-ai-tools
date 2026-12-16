"use client";

import { useEffect, useRef } from "react";

const layers = ["orbit", "wave", "star"] as const;

export function HomeOrbitBackdrop() {
  const backdrop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = backdrop.current;
    if (!root || !window.IntersectionObserver) return;

    const motion = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const clips = root.querySelectorAll("video");
    let visible = false;

    function update() {
      for (const clip of clips) {
        if (visible && motion.matches && !document.hidden) {
          if (!clip.src && clip.dataset.src) clip.src = clip.dataset.src;
          clip.muted = true;
          void clip.play().catch(() => { /* Keep the still artwork if autoplay is blocked. */ });
        } else {
          clip.pause();
        }
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(root);
    motion.addEventListener?.("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      motion.removeEventListener?.("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <div ref={backdrop} className="home-art" aria-hidden="true">
      {layers.map((layer) => (
        <div className={`home-art-${layer}`} key={layer}>
          <video
            data-src={`/redesign/home/ai-orbit/${layer}.mp4`}
            muted
            loop
            playsInline
            disablePictureInPicture
            tabIndex={-1}
            preload="none"
            onPlaying={(event) => { event.currentTarget.dataset.playing = "true"; }}
            onError={(event) => { delete event.currentTarget.dataset.playing; }}
          />
        </div>
      ))}
    </div>
  );
}
