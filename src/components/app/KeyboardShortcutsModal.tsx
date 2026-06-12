import { useEffect, useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Keyboard } from "lucide-react";
import { useHotkey } from "@/hooks/useHotkey";

function useIsMac() {
  return useMemo(() => {
    if (typeof navigator === "undefined") return false;
    return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  }, []);
}

function buildShortcuts(isMac: boolean) {
  const MOD = isMac ? "⌘" : "Ctrl";
  return [
    {
      section: "Navigation",
      items: [
        { keys: [MOD, "K"], label: "Open command bar" },
        { keys: [MOD, "/"], label: "Show keyboard shortcuts" },
        { keys: ["G"], label: "Open command bar (alt)" },
        { keys: ["1"], label: "Go to Inbox" },
        { keys: ["2"], label: "Go to Today" },
        { keys: ["3"], label: "Go to Upcoming" },
        { keys: ["4"], label: "Go to Notes" },
        { keys: ["5"], label: "Go to Archives" },
        { keys: ["I"], label: "Toggle Inbox panel" },
        { keys: ["["], label: "Toggle sidebar" },
      ],
    },
    {
      section: "Creation",
      items: [
        { keys: ["⇧", "T"], label: "New task (Inbox or Today)" },
        { keys: ["⇧", "N"], label: "New note" },
        { keys: ["C"], label: "Quick prompt: new task in Inbox" },
      ],
    },
    {
      section: "Edition (task detail)",
      items: [
        { keys: ["D"], label: "Open date picker on current task" },
        { keys: ["E"], label: "Edit task title" },
        { keys: ["Space"], label: "Open task detail" },
        { keys: ["X"], label: "Toggle complete" },
        { keys: ["Del"], label: "Delete task" },
        { keys: [MOD, "↵"], label: "Submit comment / save form" },
        { keys: ["J"], label: "Next task (in drawer)" },
        { keys: ["K"], label: "Previous task (in drawer)" },
        { keys: ["Alt", "↓"], label: "Next task (alt)" },
        { keys: ["Alt", "↑"], label: "Previous task (alt)" },
      ],
    },
    {
      section: "Lists",
      items: [
        { keys: ["↑"], label: "Move focus up" },
        { keys: ["↓"], label: "Move focus down" },
        { keys: ["↵"], label: "Open focused item" },
        { keys: ["Home"], label: "Jump to first item" },
        { keys: ["End"], label: "Jump to last item" },
      ],
    },
    {
      section: "Timer & Focus",
      items: [
        { keys: ["⇧", "P"], label: "Start / stop Pomodoro" },
        { keys: ["F"], label: "Toggle Focus mode" },
      ],
    },
    {
      section: "General",
      items: [
        { keys: ["?"], label: "Show keyboard shortcuts" },
        { keys: ["Esc"], label: "Close modal / popover" },
      ],
    },
  ];
}

export function KeyboardShortcutsModal() {
  const [open, setOpen] = useState(false);
  const isMac = useIsMac();
  const SHORTCUTS = useMemo(() => buildShortcuts(isMac), [isMac]);

  useHotkey("?", () => setOpen(true), []);
  useHotkey("mod+/", () => setOpen(true), []);

  // Allow opening from anywhere via window event (e.g. command bar item).
  useEffect(() => {
    const fn = () => setOpen(true);
    window.addEventListener("sotas:open-shortcuts", fn);
    return () => window.removeEventListener("sotas:open-shortcuts", fn);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          className="fixed bottom-4 right-4 z-40 h-8 w-8 rounded-full bg-muted/80 backdrop-blur border border-border shadow-lg hidden lg:flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
        >
          <Keyboard className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5" />
            Keyboard Shortcuts
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 mt-2">
          {SHORTCUTS.map((section) => (
            <div key={section.section}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                {section.section}
              </h3>
              <div className="space-y-1">
                {section.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-muted/50">
                    <span className="text-sm text-foreground">{item.label}</span>
                    <div className="flex items-center gap-1">
                      {item.keys.map((key, i) => (
                        <kbd
                          key={`${key}-${i}`}
                          className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-muted border border-border text-[11px] font-mono font-medium text-muted-foreground shadow-sm"
                        >
                          {key}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
