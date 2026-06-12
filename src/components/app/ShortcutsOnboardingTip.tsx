import { useEffect, useState } from "react";
import { X, Sparkles } from "lucide-react";

const STORAGE_KEY = "sotas_shortcuts_tip_seen";
const AUTO_HIDE_MS = 15000;

const TIPS = [
  { keys: ["⌘", "K"], label: "Open the command bar" },
  { keys: ["⇧", "T"], label: "New task" },
  { keys: ["?"], label: "See all shortcuts" },
];

export function ShortcutsOnboardingTip() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return;
    } catch { /* ignore */ }
    // Slight delay so it doesn't pop instantly with the rest of the UI.
    const showT = window.setTimeout(() => setVisible(true), 1500);
    const hideT = window.setTimeout(() => dismiss(), 1500 + AUTO_HIDE_MS);
    return () => {
      window.clearTimeout(showT);
      window.clearTimeout(hideT);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(STORAGE_KEY, "1"); } catch { /* ignore */ }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-16 right-4 z-40 hidden lg:block w-[300px] rounded-xl border border-border/60 bg-popover shadow-brand overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-400"
      role="dialog"
      aria-label="Keyboard shortcuts tip"
    >
      {/* Brand gradient accent */}
      <div className="h-1 w-full bg-sotas" />
      <div className="flex items-start gap-2.5 px-3.5 pt-3">
        <div className="h-7 w-7 rounded-lg bg-sotas flex items-center justify-center shrink-0 shadow-brand-sm">
          <Sparkles className="h-3.5 w-3.5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-foreground tracking-tight">Try these shortcuts</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Speed up your workflow.</p>
        </div>
        <button
          onClick={dismiss}
          className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ul className="px-3.5 pt-2.5 pb-2 space-y-0.5">
        {TIPS.map((t) => (
          <li key={t.label} className="flex items-center justify-between py-1.5">
            <span className="text-[12px] text-foreground">{t.label}</span>
            <span className="flex items-center gap-1">
              {t.keys.map((k) => (
                <kbd
                  key={k}
                  className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-muted border border-border/60 text-[10px] font-mono text-foreground/80 shadow-sm"
                >
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="border-t border-border/60 px-3.5 py-2 flex justify-end bg-muted/30">
        <button
          onClick={dismiss}
          className="text-[11px] font-mono uppercase tracking-wider font-medium text-primary hover:text-primary/80 transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
