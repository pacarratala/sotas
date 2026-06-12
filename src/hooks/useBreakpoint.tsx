import { useEffect, useState } from "react";

/**
 * Responsive breakpoint hook — aligned with stage-1 shell:
 *   mobile  < 640
 *   tablet  640-1024
 *   desktop > 1024
 *
 * Returns the current breakpoint and convenience booleans.
 * Server-render safe (returns "desktop" until first effect run).
 */
export type Breakpoint = "mobile" | "tablet" | "desktop";

const MOBILE_MAX = 640;
const TABLET_MAX = 1024;

function read(): Breakpoint {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < MOBILE_MAX) return "mobile";
  if (w < TABLET_MAX) return "tablet";
  return "desktop";
}

export function useBreakpoint() {
  const [bp, setBp] = useState<Breakpoint>(() => read());

  useEffect(() => {
    const onResize = () => setBp(read());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return {
    breakpoint: bp,
    isMobile: bp === "mobile",
    isTablet: bp === "tablet",
    isDesktop: bp === "desktop",
    /** True for tablet OR desktop — handy for "≥ sm" conditions. */
    atLeastTablet: bp !== "mobile",
    /** True for mobile OR tablet — handy for "< lg" conditions. */
    belowDesktop: bp !== "desktop",
  };
}
