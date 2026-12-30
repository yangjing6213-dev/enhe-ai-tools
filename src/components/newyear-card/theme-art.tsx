"use client";
import type { NewYearTheme, NewYearThemeId } from "@/lib/newyear-card";

/** 精致 SVG 主题图标（非 emoji）：气球松树/彩带迎新/云朵星愿/考拉花束/红福迎新/气球出发 */
export function ThemeIcon({ id, accent, soft, size = 56 }: { id: NewYearThemeId; accent: string; soft: string; size?: number }) {
  const s = { width: size, height: size } as const;
  if (id === "sakura") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <ellipse cx="24" cy="18" rx="11" ry="13" fill="#f29b7e" opacity=".9" />
      <ellipse cx="41" cy="15" rx="10" ry="12" fill={soft} opacity=".9" />
      <ellipse cx="33" cy="26" rx="10" ry="12" fill={accent} opacity=".85" />
      <path d="M24 31q2 8 7 12M41 27q-2 8-8 13M33 38v6" fill="none" stroke="#8a5a44" strokeWidth="1.4" />
      <path d="M33 44l-7 12h14Z" fill="#2e4a3a" /><path d="M33 50l-8 12h16Z" fill="#243d30" />
      <circle cx="30" cy="54" r="1.4" fill="#ffd98a" /><circle cx="36" cy="58" r="1.4" fill="#ffd98a" /></svg>);
  if (id === "cat") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      {[[14, 14, accent], [30, 10, soft], [46, 16, "#7fb8d9"], [20, 28, "#e58aa5"], [42, 30, accent], [32, 22, "#93b47e"]].map(([x, y, c], i) => (
        <rect key={i} x={Number(x) - 3} y={Number(y) - 1.6} width="6" height="3.2" rx="1.6" fill={String(c)} transform={`rotate(${i * 47} ${x} ${y})`} />))}
      <path d="M12 44q10-8 20 0t20 0" fill="none" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M32 36l2.2 5.4 5.8.6-4.3 3.9 1.3 5.7L32 48.7l-5 2.9 1.3-5.7-4.3-3.9 5.8-.6Z" fill={soft} stroke={accent} strokeWidth="1.2" strokeLinejoin="round" /></svg>);
  if (id === "cloud") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <path d="M14 46a11 11 0 1 1 4-21 14 14 0 0 1 26-3 11 11 0 1 1 6 24Z" fill="#ffffff" stroke="#bcd6ea" strokeWidth="2" />
      <path d="M40 12l2 5 5.4.6-4 3.6 1.2 5.3L40 23.6l-4.6 2.9 1.2-5.3-4-3.6L38 17Z" fill="#ffd98a" stroke={accent} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="26" cy="38" r="1.8" fill="#5b7d8f" /><circle cx="38" cy="38" r="1.8" fill="#5b7d8f" />
      <path d="M29 43q3.5 3 7 0" fill="none" stroke="#5b7d8f" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="20" cy="43" rx="3.6" ry="2.2" fill="#f6c6d3" /><ellipse cx="44" cy="43" rx="3.6" ry="2.2" fill="#f6c6d3" /></svg>);
  if (id === "moon") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <circle cx="15" cy="24" r="10" fill="#c9c2bb" /><circle cx="49" cy="24" r="10" fill="#c9c2bb" />
      <circle cx="15" cy="24" r="5.5" fill="#f2d7d7" /><circle cx="49" cy="24" r="5.5" fill="#f2d7d7" />
      <ellipse cx="32" cy="34" rx="19" ry="17" fill="#ddd6cf" />
      <ellipse cx="32" cy="38" rx="6" ry="7.5" fill="#5a5350" />
      <circle cx="22" cy="32" r="2.4" fill="#3a3432" /><circle cx="42" cy="32" r="2.4" fill="#3a3432" />
      <ellipse cx="18" cy="40" rx="3.8" ry="2.4" fill="#f2b8c6" opacity=".85" /><ellipse cx="46" cy="40" rx="3.8" ry="2.4" fill="#f2b8c6" opacity=".85" />
      {[[14, 54], [26, 57], [38, 57], [50, 54]].map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="4.6" fill={i % 2 ? "#fff" : "#f6c6d3"} stroke={accent} strokeWidth=".8" /><circle cx={x} cy={y} r="1.6" fill="#f2c14e" /></g>))}</svg>);
  if (id === "bouquet") return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <rect x="15" y="15" width="34" height="34" rx="4" fill="#c93a26" transform="rotate(45 32 32)" />
      <rect x="19.5" y="19.5" width="25" height="25" rx="3" fill="none" stroke={soft} strokeWidth="1.6" transform="rotate(45 32 32)" />
      <text x="32" y="41" textAnchor="middle" fontSize="22" fontWeight="900" fill="#ffe9c9" fontFamily="serif">福</text></svg>);
  return (
    <svg viewBox="0 0 64 64" style={s} aria-hidden>
      <ellipse cx="20" cy="20" rx="11" ry="13" fill="#f29b7e" />
      <ellipse cx="40" cy="14" rx="12" ry="14" fill={soft} />
      <ellipse cx="50" cy="30" rx="10" ry="12" fill="#e58aa5" />
      <ellipse cx="31" cy="33" rx="11" ry="13" fill={accent} opacity=".9" />
      <path d="M20 33q4 10 10 15M40 28q-2 12-8 19M50 42q-8 6-16 8M31 46v6" fill="none" stroke="#8a5a44" strokeWidth="1.4" />
      <path d="M24 54h16l-2.4 7H26.4Z" fill="#b5764a" /></svg>);
}

/** 卡正面插画背景：主题图标 + 柔和光晕（背景图为高清主题图时作衬底） */
export function FrontScene({ theme }: { theme: NewYearTheme }) {
  const { id, accent, soft } = theme;
  return (
    <svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs><linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={theme.card[0]} /><stop offset="100%" stopColor={theme.card[1]} /></linearGradient></defs>
      <rect width="120" height="160" fill={`url(#g-${id})`} />
      <circle cx="96" cy="26" r="30" fill={accent} opacity=".18" /><circle cx="14" cy="130" r="34" fill={soft} opacity=".3" />
      <g transform="translate(28 10)"><ThemeIcon id={id} accent={accent} soft={soft} size={64} /></g>
      {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={(i * 41) % 120} cy={(i * 53) % 150} r={i % 4 === 0 ? 1.7 : 1} fill={accent} opacity=".45" />)}
      <path d="M0 148Q40 134 80 146T120 142V160H0Z" fill={soft} opacity=".45" />
    </svg>
  );
}
