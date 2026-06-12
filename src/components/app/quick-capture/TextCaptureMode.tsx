import { useEffect, useRef, useState } from "react";
import { useCaptureDispatch } from "@/hooks/useCaptureDispatch";
import { CaptureActions } from "./CaptureActions";

export function TextCaptureMode() {
  const [text, setText] = useState("");
  const dispatch = useCaptureDispatch();
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { ref.current?.focus(); }, []);

  const handleSave = async ({ target, projectId }: { target: "inbox" | "task" | "note"; projectId: string | null }) => {
    if (!text.trim()) return;
    const firstLine = text.trim().split("\n")[0].slice(0, 100);
    await dispatch(
      { kind: "text", title: firstLine, body: text.trim() },
      { target, projectId }
    );
    setText("");
    ref.current?.focus();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col">
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handleSave({ target: "inbox", projectId: null });
            } else if (e.key === "Escape") {
              setText("");
            }
          }}
          placeholder="What's on your mind?"
          className="flex-1 w-full resize-none bg-transparent text-sm leading-relaxed placeholder:text-muted-foreground focus:outline-none"
        />
        <div className="text-[11px] text-muted-foreground mt-2">
          <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">⌘/Ctrl+Enter</kbd> to save,{" "}
          <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">Esc</kbd> to clear. Markdown supported.
        </div>
      </div>
      <CaptureActions
        canSave={text.trim().length > 0}
        onSave={handleSave}
        onDiscard={() => setText("")}
      />
    </div>
  );
}
