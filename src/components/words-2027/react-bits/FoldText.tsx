// Adapted from https://www.reactbits.dev/r/FoldText-TS-CSS.json • David Haz • see LICENSE.md
// Only the on-mount paper fold is needed here. CSS handles the stagger and crease.
import "./FoldText.css";

export default function FoldText({ text }: { text: string }) {
  return (
    <span className="wl-fold" key={text}>
      {Array.from(text).map((char, i) => char === " " ? char : (
        <span key={i} className="wl-fold-segment">
          <span className="wl-fold-piece" data-fold-text={char} style={{ animationDelay: (160 + i * 45) + "ms" }}>
            {char}
          </span>
        </span>
      ))}
    </span>
  );
}
