"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** While a review photo/video is still in its safety check, re-reads the page every few seconds so the chip updates by itself. */
export function RefreshWhileChecking({ active, everyMs = 8000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => router.refresh(), everyMs);
    return () => window.clearInterval(id);
  }, [active, everyMs, router]);
  return null;
}
