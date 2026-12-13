"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";

export function MobilePurchaseBar(props: ComponentPropsWithoutRef<"aside">) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const bar = ref.current;
    if (!bar || typeof ResizeObserver === "undefined") return;

    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      // The border box includes the device safe area and any wrapped button text.
      const height = Math.ceil(bar.getBoundingClientRect().height);
      if (height) root.style.setProperty("--tool-purchase-bar-height", `${height}px`);
      else root.style.removeProperty("--tool-purchase-bar-height");
    });
    observer.observe(bar, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--tool-purchase-bar-height");
    };
  }, []);

  return <aside ref={ref} {...props} />;
}
