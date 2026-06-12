import { useEffect, useState } from "react";

/**
 * useVisualViewport — tracks the on-screen keyboard inset on mobile.
 *
 * Returns the number of CSS pixels currently obscured at the bottom of the
 * layout viewport by the virtual keyboard (or any OS chrome overlapping the
 * visualViewport). Returns 0 on desktop / when no keyboard is shown.
 *
 * Use this to shrink bottom-sheets and full-screen modals so the focused
 * input stays above the keyboard.
 */
export function useVisualViewport(): { keyboardInset: number; height: number } {
  const [state, setState] = useState({
    keyboardInset: 0,
    height: typeof window !== "undefined" ? window.innerHeight : 0,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;

    const update = () => {
      // Inset = how much of the layout viewport is hidden at the bottom.
      const inset = Math.max(
        0,
        window.innerHeight - vv.height - vv.offsetTop,
      );
      setState({
        keyboardInset: inset > 80 ? inset : 0, // ignore small chrome shifts
        height: vv.height,
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return state;
}

/**
 * Sets a CSS variable `--keyboard-inset` on :root reflecting the live keyboard
 * height. Mount once at the app shell; any component can then use
 * `padding-bottom: var(--keyboard-inset, 0px)` or `bottom: var(--keyboard-inset)`.
 */
export function useGlobalKeyboardInsetVar() {
  const { keyboardInset } = useVisualViewport();
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--keyboard-inset",
      `${keyboardInset}px`,
    );
    document.documentElement.dataset.kbOpen = keyboardInset > 0 ? "true" : "false";
  }, [keyboardInset]);
}
