"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Scroll-triggered entrance for landing-page sections.
 *
 * State machine keeps it SSR/no-JS safe:
 *   "init"   — server render and first paint: no hiding class, content
 *              visible (no-JS visitors never see a blank page).
 *   "hidden" — set right after mount, before the observer fires.
 *   "shown"  — the section entered the viewport; swaps in the
 *              folia-rise entrance animation.
 *
 * The hidden→shown flip never flashes on load because sections above
 * the fold are intersecting already when the observer attaches.
 */
export function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"init" | "hidden" | "shown">("init");

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setState("shown");
      return;
    }

    setState("hidden");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setState("shown");
            observer.disconnect();
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const motionClass =
    state === "shown" ? "folia-rise" : state === "hidden" ? "opacity-0" : "";

  return (
    <div ref={ref} className={`${className} ${motionClass}`.trim()}>
      {children}
    </div>
  );
}
