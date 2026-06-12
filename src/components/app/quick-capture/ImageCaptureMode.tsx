import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, Clipboard, ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useCaptures } from "@/hooks/useCaptures";
import { useCaptureDispatch } from "@/hooks/useCaptureDispatch";
import { useToast } from "@/hooks/use-toast";
import { CaptureActions } from "./CaptureActions";

export function ImageCaptureMode() {
  const { user } = useAuth();
  const { uploadImage } = useCaptures(user?.id ?? null);
  const dispatch = useCaptureDispatch();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const accept = useCallback((f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast({ title: "Not an image", variant: "destructive" });
      return;
    }
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
  }, [previewUrl, toast]);

  // Paste from clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
      if (!item) return;
      const f = item.getAsFile();
      if (f) accept(f);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [accept]);

  const handlePasteBtn = async () => {
    try {
      const items = await (navigator.clipboard as Clipboard & { read?: () => Promise<ClipboardItem[]> }).read?.();
      if (!items) throw new Error("not supported");
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) { accept(new File([await item.getType(type)], "clipboard.png", { type })); return; }
      }
      toast({ title: "No image in clipboard" });
    } catch {
      toast({ title: "Clipboard access denied", description: "Try Cmd/Ctrl + V instead." });
    }
  };

  const handleSave = async ({ target, projectId }: { target: "inbox" | "task" | "note"; projectId: string | null }) => {
    if (!file) return;
    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const path = await uploadImage(file, ext);
    if (!path) return;
    await dispatch(
      {
        kind: "image",
        title: caption.trim() || file.name,
        body: caption.trim() || null,
        file_path: path,
      },
      { target, projectId }
    );
    setFile(null); setCaption("");
    if (previewUrl) { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {!file ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault(); setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) accept(f);
            }}
            className={cn(
              "border-2 border-dashed rounded-lg flex flex-col items-center justify-center p-8 text-center transition-colors min-h-[180px]",
              dragging ? "border-primary bg-primary/5" : "border-border bg-muted/20"
            )}
          >
            <ImageIcon className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-sm text-foreground mb-1">Drop an image here</p>
            <p className="text-xs text-muted-foreground mb-4">or paste with ⌘/Ctrl+V</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs hover:bg-primary/90"
              >
                <Upload className="h-3.5 w-3.5" /> Choose file
              </button>
              <button
                type="button"
                onClick={handlePasteBtn}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-background text-xs hover:bg-muted"
              >
                <Clipboard className="h-3.5 w-3.5" /> Paste
              </button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => accept(e.target.files?.[0] ?? null)}
            />
          </div>
        ) : (
          <>
            <div className="relative rounded-lg overflow-hidden border border-border">
              <img src={previewUrl ?? ""} alt="" className="w-full max-h-[260px] object-contain bg-muted/40" />
              <button
                onClick={() => { setFile(null); if (previewUrl) URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }}
                className="absolute top-2 right-2 h-7 w-7 rounded-full bg-foreground/70 text-background hover:bg-foreground flex items-center justify-center"
                aria-label="Remove image"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption…"
              className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </>
        )}
      </div>
      <CaptureActions
        canSave={!!file}
        onSave={handleSave}
        onDiscard={() => { setFile(null); setCaption(""); if (previewUrl) URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }}
      />
    </div>
  );
}
