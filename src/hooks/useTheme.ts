import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "theme";
const HC_STORAGE_KEY = "high-contrast";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
  if (stored === "light" || stored === "dark") return stored;
  return "light";
}

function getInitialHC(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(HC_STORAGE_KEY) === "true";
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [highContrast, setHCState] = useState<boolean>(getInitialHC);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("high-contrast", highContrast);
    localStorage.setItem(HC_STORAGE_KEY, String(highContrast));
  }, [highContrast]);

  const setTheme = (t: Theme) => setThemeState(t);
  const toggle = () => setThemeState((t) => (t === "dark" ? "light" : "dark"));
  const toggleHighContrast = () => setHCState((v) => !v);

  return { theme, setTheme, toggle, highContrast, toggleHighContrast };
}
