import type { NewYearMusicId } from "@/lib/newyear-card";

/**
 * 预设背景音乐：WebAudio 程序合成治愈和弦（原创生成，无版权风险，不加载外部音频）。
 * 英文名 Warm Hug / Moonlight Lullaby / Sakura Breeze / Slow Morning。
 */
const CHORDS: Record<Exclude<NewYearMusicId, "none">, { roots: number[][]; tempo: number; wave: OscillatorType; bright: number }> = {
  // Cmaj7 - Am7 - Fmaj7 - G6
  "warm-hug": { roots: [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]], tempo: 2400, wave: "sine", bright: 0.16 },
  // Am add9 - Fmaj7 - Cmaj7 - G
  "moonlight": { roots: [[220, 329.6, 493.9], [174.6, 329.6, 440], [261.6, 392, 493.9], [196, 293.7, 392]], tempo: 3200, wave: "sine", bright: 0.12 },
  // F - G - Em - Am (light arpeggio)
  "sakura-breeze": { roots: [[349.2, 440, 523.3], [392, 493.9, 587.3], [329.6, 392, 493.9], [440, 523.3, 659.3]], tempo: 1800, wave: "triangle", bright: 0.1 },
  // C - G/B - Am - F
  "slow-morning": { roots: [[261.6, 329.6, 392], [246.9, 293.7, 392], [220, 261.6, 329.6], [174.6, 220, 349.2]], tempo: 2600, wave: "triangle", bright: 0.13 },
  // D - A/C# - Bm - G (golden hour glow)
  "golden-hour": { roots: [[293.7, 370, 440], [277.2, 329.6, 440], [246.9, 293.7, 370], [196, 293.7, 392]], tempo: 2800, wave: "sine", bright: 0.15 },
};

export class HealingMusic {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private master: GainNode | null = null;
  playing = false;
  private volume = 0.9;
  setVolume(v: number) { this.volume = Math.min(1, Math.max(0, v)); if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05); }

  start(id: NewYearMusicId) {
    if (id === "none" || typeof window === "undefined") return;
    this.stop();
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 2400;
    this.master.connect(filter); filter.connect(this.ctx.destination);
    const cfg = CHORDS[id];
    let step = 0;
    const playChord = () => {
      if (!this.ctx || !this.master) return;
      const chord = cfg.roots[step % cfg.roots.length]; step++;
      const now = this.ctx.currentTime;
      chord.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator(); const g = this.ctx!.createGain();
        osc.type = cfg.wave; osc.frequency.value = freq;
        const t = now + i * 0.22;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(cfg.bright / chord.length * 2.2, t + 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, t + cfg.tempo / 1000 + 0.6);
        osc.connect(g); g.connect(this.master!);
        osc.start(t); osc.stop(t + cfg.tempo / 1000 + 0.8);
      });
      // soft bass root
      const bass = this.ctx.createOscillator(); const bg = this.ctx.createGain();
      bass.type = "sine"; bass.frequency.value = chord[0] / 2;
      bg.gain.setValueAtTime(0, now); bg.gain.linearRampToValueAtTime(0.07, now + 0.4);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + cfg.tempo / 1000 + 0.5);
      bass.connect(bg); bg.connect(this.master); bass.start(now); bass.stop(now + cfg.tempo / 1000 + 0.7);
    };
    playChord();
    this.timer = setInterval(playChord, cfg.tempo);
    this.playing = true;
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null; this.playing = false;
    if (this.ctx) { void this.ctx.close().catch(() => {}); this.ctx = null; }
  }
}
