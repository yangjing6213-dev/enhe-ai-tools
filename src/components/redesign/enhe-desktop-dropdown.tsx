"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PrefetchLink } from "@/components/prefetch-link";
import {
  NavigationMenuContent,
  NavigationMenuLink,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { isCurrentNavigationItem } from "./navigation";
import type { RedesignNavItem } from "./types";

export function EnheDesktopDropdown({ item, pathname }: { item: RedesignNavItem; pathname?: string }) {
  const native = useRef<HTMLDetailsElement>(null);
  const [enhanced, setEnhanced] = useState(false);

  useLayoutEffect(() => {
    const menu = native.current;
    if (!menu) return;
    // Keep a visitor's open menu and keyboard focus intact while React starts.
    if (!menu.open && !menu.contains(document.activeElement) && !menu.matches(":active")) {
      setEnhanced(true);
      return;
    }
    const leave = (event: Event) => {
      if (event.target instanceof Node && !menu.contains(event.target)) setEnhanced(true);
    };
    document.addEventListener("pointerdown", leave);
    document.addEventListener("focusin", leave);
    return () => {
      document.removeEventListener("pointerdown", leave);
      document.removeEventListener("focusin", leave);
    };
  }, [enhanced]);

  const label = <span className="redesign-nav-label">{item.label}</span>;
  const current = isCurrentNavigationItem(pathname, item) ? "page" : undefined;
  if (!enhanced) {
    return (
      <details ref={native} name="enhe-desktop-dropdown" className="redesign-nav-dropdown" suppressHydrationWarning
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          // Avoid dismissing a queued dialog that opens as the menu closes.
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }}>
        <summary role="button" className={navigationMenuTriggerStyle({ className: "redesign-nav-link" })} aria-current={current}>
          {label}
        </summary>
        <div className="redesign-nav-dropdown-panel redesign-nav-menu-content">
          {item.children?.map(child => (
            <a key={child.href} href={child.href} aria-current={isCurrentNavigationItem(pathname, child) ? "page" : undefined}>
              {child.label}
            </a>
          ))}
        </div>
      </details>
    );
  }

  return (
    <>
      <NavigationMenuTrigger className="redesign-nav-link" aria-current={current}>{label}</NavigationMenuTrigger>
      <NavigationMenuContent className="redesign-nav-menu-content">
        {item.children?.map(child => (
          <NavigationMenuLink key={child.href} asChild>
            <PrefetchLink className="redesign-nav-dropdown-item" href={child.href} prefetch={false} aria-current={isCurrentNavigationItem(pathname, child) ? "page" : undefined}>
              {child.label}
            </PrefetchLink>
          </NavigationMenuLink>
        ))}
      </NavigationMenuContent>
    </>
  );
}
