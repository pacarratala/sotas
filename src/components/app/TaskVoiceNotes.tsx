import { useEffect, useState } from "react";
import { Mic, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceNotes } from "@/hooks/useVoiceNotes";
import { VoiceNotesList } from "./VoiceNote";

/**
 * Always-visible collapsible voice-notes section for the task detail drawer.
 *
 * Mirrors the `TaskComments` pattern: a single-row header button shows a mic
 * icon + the recording count and a chevron, expanding the full list (recorder
 * + playback) inline on click.
 *
 * Also marks all voice notes as "read" the first time the section becomes
 * visible (drawer opened with hideHeader, or user expands the section), so the
 * unread badge on TaskCards across Today / This week / Next week clears.
 */
export function TaskVoiceNotes({
  taskId,
  userId,
  defaultOpen = false,
  hideHeader = false,
}: {
  taskId: string;
  userId: string;
  defaultOpen?: boolean;
  hideHeader?: boolean;
}) {
  // Lightweight read just to surface the count in the header. The actual
  // list/recorder lives inside `VoiceNotesList`, which fetches independently.
  const { notes, markAllRead } = useVoiceNotes(taskId, userId);
  const [open, setOpen] = useState(defaultOpen);
  const count = notes.length;
  const showInline = hideHeader || open;

  useEffect(() => {
    if (showInline && notes.some((n) => !n.read_at)) {
      void markAllRead();
    }
  }, [showInline, notes, markAllRead]);


  return (
    <div className={cn(hideHeader ? "" : "pt-4 border-t border-border")}>
      {!hideHeader && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 w-full text-sm font-medium text-foreground hover:text-foreground py-1.5 px-1 rounded-md hover:bg-muted/40 transition-colors"
          aria-expanded={open}
        >
          <Mic className="h-4 w-4 text-muted-foreground" />
          <span>Voice notes</span>
          {count > 0 && (
            <span className="text-xs text-muted-foreground">
              ({count} recording{count > 1 ? "s" : ""})
            </span>
          )}
          <ChevronRight
            className={cn(
              "h-3.5 w-3.5 ml-auto text-muted-foreground transition-transform",
              open && "rotate-90",
            )}
          />
        </button>
      )}

      {showInline && (
        <div className={cn(hideHeader ? "" : "mt-2 -mx-5")}>
          <VoiceNotesList taskId={taskId} userId={userId} />
        </div>
      )}
    </div>
  );
}
