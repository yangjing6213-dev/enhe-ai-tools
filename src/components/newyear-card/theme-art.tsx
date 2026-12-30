"use client";
import type { NewYearTheme, NewYearThemeId } from "@/lib/newyear-card";

/** 精致 SVG 主题图标（非 emoji）：樱花/猫咪/云朵/星月/花束/极光 */
export function ThemeIcon({ id, accent, soft, size = 56 }: { id: NewYearThemeId; accent: string; soft: string; size?: number }) {
  const s = { width: size, height: size } as const;
  if (id === "sakura") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>{[0, 72, 144, 216, 288].map((r) => (
      <path key={r} transform={`rotate(${r} 32 32)`} d="M32 6c7 7 7 16 0 22-7-6-7-15 0-22Z" fill={soft} stroke={accent} strokeWidth="1.6" />))}
      <circle cx="32" cy="32" r="5" fill="#fff3c9" stroke={accent} strokeWidth="1.6" />
      {[26, 32, 38].map((x) => <circle key={x} cx={x} cy={30} r="1.4" fill={accent} />)}</svg>);
  if (id === "cat") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M14 24 18 10l11 8M50 24 46 10 35 18" fill="#fff8ec" stroke={accent} strokeWidth="2.4" strokeLinejoin="round" />
      <ellipse cx="32" cy="36" rx="19" ry="16" fill="#fff8ec" stroke={accent} strokeWidth="2.4" />
      <path d="M21 35q3-3 6 0M37 35q3-3 6 0" fill="none" stroke="#8a6a4a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M30 41h4l-2 2.4Z" fill={accent} /><path d="M32 43.4q0 3-4 3M32 43.4q0 3 4 3" fill="none" stroke="#8a6a4a" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="19" cy="42" rx="4" ry="2.6" fill="#f6c6c6" opacity=".8" /><ellipse cx="45" cy="42" rx="4" ry="2.6" fill="#f6c6c6" opacity=".8" />
      <path d="M8 38h8M9 44l7-2M56 38h-8M55 44l-7-2" stroke={soft} strokeWidth="1.8" strokeLinecap="round" /></svg>);
  if (id === "cloud") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M14 44a10 10 0 1 1 4-19 13 13 0 0 1 24-3 10 10 0 1 1 8 22Z" fill="#ffffff" stroke={accent} strokeWidth="2.2" />
      <path d="M18 50q14 8 28 0" fill="none" stroke="#f2a7bb" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M21 55q11 6 22 0" fill="none" stroke="#f6cf8b" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="27" cy="36" r="1.8" fill="#5b7d8f" /><circle cx="38" cy="36" r="1.8" fill="#5b7d8f" />
      <path d="M29 41q3.5 3 7 0" fill="none" stroke="#5b7d8f" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="21" cy="41" rx="3.6" ry="2.2" fill="#f6c6d3" /><ellipse cx="44" cy="41" rx="3.6" ry="2.2" fill="#f6c6d3" /></svg>);
  if (id === "moon") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M42 8a24 24 0 1 0 14 34A27 27 0 0 1 42 8Z" fill="#ffe9b0" stroke={accent} strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 14l1.8 4.6L54 20l-4.2 1.6L48 26l-1.8-4.4L42 20l4.2-1.4Z" fill="#fff6d8" />
      <circle cx="20" cy="18" r="1.8" fill="#fff" /><circle cx="54" cy="38" r="1.5" fill="#fff" /><circle cx="14" cy="40" r="1.3" fill="#fff" />
      <path d="M24 34q3-2.6 6 0" fill="none" stroke="#a97e2f" strokeWidth="2" strokeLinecap="round" /></svg>);
  if (id === "bouquet") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M20 34 32 58 44 34l-7 4h-10Z" fill="#fdf6e3" stroke={accent} strokeWidth="2" strokeLinejoin="round" />
      <path d="M25 44h14" stroke="#e58aa5" strokeWidth="3" strokeLinecap="round" />
      {[[20, 26, "#f2a7bb"], [32, 18, "#f6cf8b"], [44, 26, "#e58aa5"], [26, 32, "#fff"], [38, 32, "#f9d976"]].map(([x, y, c], i) => (
        <g key={i}>{[0, 72, 144, 216, 288].map((r) => <circle key={r} cx={Number(x) + 5 * Math.cos(r * Math.PI / 180)} cy={Number(y) + 5 * Math.sin(r * Math.PI / 180)} r="5.2" fill={String(c)} stroke={accent} strokeWidth=".8" />)}
        <circle cx={Number(x)} cy={Number(y)} r="2.6" fill="#fff3c9" /></g>))}
      <path d="M14 34q-4-8 4-10 2 7-4 10ZM50 34q4-8-4-10-2 7 4 10Z" fill={soft} /></svg>);
  return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M6 22q14-12 26-4t26-6v10q-12 8-26 2T6 30Z" fill={accent} opacity=".55" />
      <path d="M6 32q14-12 26-4t26-6v8q-12 8-26 2T6 40Z" fill={soft} opacity=".5" />
      <path d="M32 40l2 5 5.4.6-4 3.6 1.2 5.3L32 51.6l-4.6 2.9 1.2-5.3-4-3.6L30 45Z" fill="#fff6d8" stroke={accent} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="14" cy="12" r="1.6" fill="#fff" /><circle cx="52" cy="10" r="1.3" fill="#fff" /></svg>);
}

/** 卡正面插画背景：主题场景 SVG + 光晕 */
export function FrontScene({ theme }: { theme: NewYearTheme }) {
  const { id, accent, soft, dark } = theme;
  return (
    <svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs><linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={theme.card[0]} /><stop offset="100%" stopColor={theme.card[1]} /></linearGradient></defs>
      <rect width="120" height="160" fill={`url(#g-${id})`} />
      <circle cx="96" cy="26" r="30" fill={accent} opacity=".22" /><circle cx="14" cy="130" r="34" fill={soft} opacity=".35" />
      {id === "sakura" && <><path d="M-6 30Q40 6 78 20T128 8" fill="none" stroke="#a9746b" strokeWidth="3" strokeLinecap="round" />
        {[[22, 20], [48, 13], [76, 18], [102, 10], [60, 26]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) scale(.55)`}><ThemeIcon id="sakura" accent={accent} soft={soft} size={64} /></g>)}
        <path d="M0 146Q30 128 60 142T120 138V160H0Z" fill={soft} opacity=".55" /></>}
      {id === "cat" && <><circle cx="60" cy="52" r="30" fill="#ffffff" opacity=".55" />
        <g transform="translate(28 20)"><ThemeIcon id="cat" accent={accent} soft={soft} size={64} /></g>
        {[[16, 108], [100, 96], [88, 126]].map(([x, y], i) => <path key={i} d={`M${x} ${y}c-4-6-14-2-12 4 1 5 7 8 12 12 5-4 11-7 12-12 2-6-8-10-12-4Z`} fill="#f2a7bb" opacity=".75" />)}
        <path d="M0 148Q40 134 80 146T120 142V160H0Z" fill={soft} opacity=".5" /></>}
      {id === "cloud" && <>{[[8, 18, 1], [66, 8, .8], [84, 52, .65]].map(([x, y, sc], i) => <g key={i} transform={`translate(${x} ${y}) scale(${sc})`}><ThemeIcon id="cloud" accent={accent} soft={soft} size={64} /></g>)}
        <path d="M-10 128Q60 84 130 128" fill="none" stroke="#f2a7bb" strokeWidth="7" opacity=".6" />
        <path d="M-10 140Q60 96 130 140" fill="none" stroke="#f6cf8b" strokeWidth="7" opacity=".6" />
        <path d="M-10 152Q60 108 130 152" fill="none" stroke="#9fd3b8" strokeWidth="7" opacity=".6" /></>}
      {id === "moon" && <><g transform="translate(28 8)"><ThemeIcon id="moon" accent={accent} soft={soft} size={64} /></g>
        {Array.from({ length: 22 }, (_, i) => <circle key={i} cx={(i * 37) % 120} cy={(i * 53) % 150} r={i % 4 === 0 ? 1.8 : 1} fill="#fff" opacity=".85" />)}
        <path d="M0 140Q34 120 66 136T120 130V160H0Z" fill="#1a2150" opacity=".85" /></>}
      {id === "bouquet" && <><g transform="translate(28 6)"><ThemeIcon id="bouquet" accent={accent} soft={soft} size={64} /></g>
        {[[14, 96], [102, 88], [92, 122], [22, 128]].map(([x, y], i) => <g key={i} transform={`translate(${x - 16} ${y - 16}) scale(.5)`}><ThemeIcon id="sakura" accent="#e58aa5" soft="#f6c6d3" size={64} /></g>)}
        <path d="M0 148Q40 134 80 146T120 142V160H0Z" fill={soft} opacity=".55" /></>}
      {id === "aurora" && <><path d="M-6 34Q34 8 66 26T126 14V44Q88 62 54 44T-6 60Z" fill={accent} opacity=".4" />
        <path d="M-6 56Q34 30 66 48T126 36V62Q88 80 54 62T-6 78Z" fill={soft} opacity=".35" />
        {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={(i * 41) % 120} cy={(i * 47) % 140} r="1.1" fill="#fff" opacity=".9" />)}
        <path d="M0 142L28 116l18 16 24-24 20 18 30-20v54H0Z" fill="#0e2a3d" opacity=".9" /></>}
      {dark && <rect width="120" height="160" fill="#ffffff" opacity=".04" />}
    </svg>
  );
}
