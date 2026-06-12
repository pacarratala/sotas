import { useState } from "react";
import { Inbox, ListTodo, FileText, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectQuickPicker } from "./ProjectQuickPicker";
import { cn } from "@/lib/utils";

export type SaveTarget = "inbox" | "task" | "note";

export interface CaptureSavePayload {
  target: SaveTarget;
  projectId: string | null;
}

export function CaptureActions({
  onSave,
  onDiscard,
  canSave,
  hideProjectPicker,
}: {
  onSave: (p: CaptureSavePayload) => Promise<void> | void;
  onDiscard: () => void;
  canSave: boolean;
  hideProjectPicker?: boolean;
}) {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [busy, setBusy] = useState<SaveTarget | null>(null);

  const fire = async (target: SaveTarget) => {
    if (!canSave || busy) return;
    setBusy(target);
    try { await onSave({ target, projectId }); }
    finally { setBusy(null); }
  };

  return (
    <div className="border-t border-border bg-background/95 backdrop-blur px-3 py-3 space-y-2">
      {!hideProjectPicker && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground uppercase tracking-wide">Destination</span>
          <ProjectQuickPicker value={projectId} onChange={setProjectId} />
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        <ActionBtn
          icon={<Inbox className="h-3.5 w-3.5" />}
          label="Inbox"
          variant="primary"
          loading={busy === "inbox"}
          disabled={!canSave}
          onClick={() => fire("inbox")}
        />
        <ActionBtn
          icon={<ListTodo className="h-3.5 w-3.5" />}
          label="Task"
          loading={busy === "task"}
          disabled={!canSave}
          onClick={() => fire("task")}
        />
        <ActionBtn
          icon={<FileText className="h-3.5 w-3.5" />}
          label="Note"
          loading={busy === "note"}
          disabled={!canSave}
          onClick={() => fire("note")}
        />
      </div>
      <button
        type="button"
        onClick={onDiscard}
        className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-destructive/80 hover:text-destructive py-1"
      >
        <Trash2 className="h-3 w-3" /> Discard
      </button>
    </div>
  );
}

function ActionBtn({
  icon, label, onClick, disabled, loading, variant,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "inline-flex flex-col items-center justify-center gap-0.5 h-12 rounded-md text-[11px] font-medium transition-colors disabled:opacity-40",
        variant === "primary"
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "bg-muted/60 hover:bg-muted text-foreground"
      )}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      <span>Save {label}</span>
    </button>
  );
}
