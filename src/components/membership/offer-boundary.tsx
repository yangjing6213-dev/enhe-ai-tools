"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { membershipOffer } from "@/lib/membership-pricing";

// Refresh an already open page at either boundary, using the server clock for the window.
export function OfferBoundary({ serverNow }: { serverNow: number }) {
  const router = useRouter();
  useEffect(() => {
    const boundary = serverNow < membershipOffer.start ? membershipOffer.start : membershipOffer.end;
    if (boundary <= serverNow) return;
    const due = Date.now() + boundary - serverNow;
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const remaining = due - Date.now();
      if (remaining <= 0) {
        document.removeEventListener("visibilitychange", check);
        router.refresh();
        return;
      }
      timer = window.setTimeout(check, Math.min(remaining, 2_147_483_647));
    };
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, serverNow]);
  return null;
}
