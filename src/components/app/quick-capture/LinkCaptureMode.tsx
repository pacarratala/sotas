import { useEffect, useRef, useState } from "react";
import { Link as LinkIcon, Loader2, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCaptureDispatch } from "@/hooks/useCaptureDispatch";
import { CaptureActions } from "./CaptureActions";

interface Preview {
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  url: string;
}

function isValidUrl(s: string) {
  try { new URL(s); return true; } catch { return false; }
}

export function LinkCaptureMode() {
  const [url, setUrl] = useState("");
  const [thoughts, setThoughts] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const dispatch = useCaptureDispatch();
  const ref = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { ref.current?.focus(); }, []);

  useEffect(() => {
    if (!isValidUrl(url)) { setPreview(null); return; }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("link-preview", { body: { url } });
        if (!ctrl.signal.aborted && !error && data && !data.error) setPreview(data as Preview);
      } catch { /* ignore */ }
      finally { if (!ctrl.signal.aborted) setLoading(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [url]);

  const handleSave = async ({ target, projectId }: { target: "inbox" | "task" | "note"; projectId: string | null }) => {
    if (!isValidUrl(url)) return;
    await dispatch(
      {
        kind: "link",
        title: preview?.title ?? url,
        body: thoughts.trim() || null,
        url,
        link_meta: preview ? { ...preview } : null,
      },
      { target, projectId }
    );
    setUrl(""); setThoughts(""); setPreview(null);
    ref.current?.focus();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="relative">
          <LinkIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            ref={ref}
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a URL…"
            className="w-full h-9 pl-8 pr-3 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          {loading && (
            <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />
          )}
        </div>

        {preview && (
          <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg border border-border overflow-hidden hover:border-primary/50 transition-colors"
          >
            {preview.image && (
              <div className="aspect-[1.91/1] bg-muted overflow-hidden">
                <img src={preview.image} alt="" className="w-full h-full object-cover" loading="lazy" />
              </div>
            )}
            <div className="p-2.5 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                {preview.siteName ?? new URL(preview.url).hostname}
                <ExternalLink className="h-2.5 w-2.5" />
              </div>
              {preview.title && <div className="text-sm font-medium leading-snug line-clamp-2">{preview.title}</div>}
              {preview.description && <div className="text-xs text-muted-foreground line-clamp-2">{preview.description}</div>}
            </div>
          </a>
        )}

        {isValidUrl(url) && (
          <textarea
            value={thoughts}
            onChange={(e) => setThoughts(e.target.value)}
            placeholder="Add your thoughts…"
            rows={3}
            className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        )}
      </div>
      <CaptureActions
        canSave={isValidUrl(url)}
        onSave={handleSave}
        onDiscard={() => { setUrl(""); setThoughts(""); setPreview(null); }}
      />
    </div>
  );
}
