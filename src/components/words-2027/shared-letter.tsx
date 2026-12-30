"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Letter } from "@/lib/words-2027/letter";
import { LetterScene } from "./scene";
import styles from "./shared-letter.module.css";

export function SharedLetter() {
  const [letter, setLetter] = useState<Letter | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current: AbortController;
    async function open() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      setLetter(null);
      setError("");
      const token = location.hash.slice(1);
      if (!/^[a-f0-9]{64}$/.test(token)) {
        setError("分享链接不完整，请让对方重新发送。");
        return;
      }
      try {
        const result = await fetch("/api/words-2027/open", {
          method: "POST", cache: "no-store", credentials: "omit", signal,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
        });
        if (result.status === 404) { setError("分享链接不完整或作品已不可用。"); return; }
        if (!result.ok) throw new Error("Unavailable");
        const data = await result.json() as Letter;
        if (!signal.aborted) setLetter(data);
      } catch {
        if (!signal.aborted) setError("作品暂时无法打开，请检查网络后刷新页面。");
      }
    }
    void open();
    window.addEventListener("hashchange", open);
    return () => {
      current.abort();
      window.removeEventListener("hashchange", open);
    };
  }, []);

  return (
    <div role="main" className={styles.viewer}>
      {letter ? <LetterScene letter={letter} /> :
        <div role="status">
          <strong>2027</strong>
          <p>{error || "正在装入回忆…"}</p>
          {error && <Link href="/online-tools/newyear-card">制作我的电影票</Link>}
        </div>}
    </div>
  );
}
