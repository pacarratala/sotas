import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { Loader2, Trash2, Mail, Paperclip, Image as ImageIcon, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

interface Attachment {
  id: string;
  path: string;
  name: string;
  size: number | null;
  mime_type: string | null;
}

interface FeedbackRow {
  id: string;
  user_id: string;
  email: string | null;
  category: string;
  subject: string | null;
  rating: number | null;
  message: string;
  page_url: string | null;
  user_agent: string | null;
  status: string;
  admin_notes: string | null;
  created_at: string;
  attachments: Attachment[];
}

function formatBytes(b: number | null) {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

const STATUSES = ["new", "in_progress", "resolved", "wont_fix"];
const CATEGORY_LABELS: Record<string, string> = {
  general: "💬 General",
  bug: "🐛 Bug",
  feature: "✨ Feature",
  other: "📝 Other",
};
const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  in_progress: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  resolved: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  wont_fix: "bg-neutral-500/15 text-neutral-400 border-neutral-500/30",
};

export default function AdminFeedback() {
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("feedback")
      .select("*, attachments:feedback_attachments(id, path, name, size, mime_type)")
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load feedback", description: error.message, variant: "destructive" });
    } else {
      setRows(
        ((data ?? []) as any[]).map((r) => ({
          ...r,
          attachments: (r.attachments ?? []) as Attachment[],
        })) as FeedbackRow[],
      );
    }
    setLoading(false);
  };

  const openAttachment = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("feedback-attachments")
      .createSignedUrl(path, 60 * 10);
    if (error || !data) {
      toast({ title: "Could not open file", description: error?.message, variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("feedback").update({ status }).eq("id", id);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    setRows((r) => r.map((x) => (x.id === id ? { ...x, status } : x)));
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this feedback permanently?")) return;
    const { error } = await supabase.from("feedback").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    setRows((r) => r.filter((x) => x.id !== id));
  };

  const filtered = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const countByStatus = (s: string) => rows.filter((r) => r.status === s).length;

  return (
    <div className="max-w-5xl">
        <h1 className="text-xl font-semibold tracking-tight mb-1">Feedback</h1>
        <p className="text-sm text-neutral-400 mb-6">User-submitted feedback, bug reports and feature requests.</p>

        <div className="flex flex-wrap gap-2 mb-4">
          <FilterPill active={filter === "all"} onClick={() => setFilter("all")} label={`All (${rows.length})`} />
          {STATUSES.map((s) => (
            <FilterPill
              key={s}
              active={filter === s}
              onClick={() => setFilter(s)}
              label={`${s.replace("_", " ")} (${countByStatus(s)})`}
            />
          ))}
        </div>

        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-neutral-500" />
        ) : filtered.length === 0 ? (
          <div className="rounded-md border border-neutral-800 bg-neutral-900/40 p-8 text-center text-sm text-neutral-500">
            No feedback yet.
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((f) => (
              <div
                key={f.id}
                className="rounded-md border border-neutral-800 bg-neutral-900/40 p-4 font-sans text-[13px]"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-1.5 py-0.5 rounded border border-neutral-700 text-neutral-300">
                      {CATEGORY_LABELS[f.category] ?? f.category}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border ${STATUS_COLORS[f.status] ?? ""}`}>
                      {f.status.replace("_", " ")}
                    </span>
                    {f.email && (
                      <a
                        href={`mailto:${f.email}`}
                        className="inline-flex items-center gap-1 text-neutral-400 hover:text-neutral-100"
                      >
                        <Mail className="h-3 w-3" />
                        {f.email}
                      </a>
                    )}
                    {f.page_url && <span className="text-neutral-500 font-mono">{f.page_url}</span>}
                    <span className="text-neutral-500">
                      {new Date(f.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      value={f.status}
                      onChange={(e) => updateStatus(f.id, e.target.value)}
                      className="h-7 text-[11px] bg-neutral-950 border border-neutral-800 rounded px-1.5 text-neutral-300 focus:outline-none focus:border-neutral-600"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => remove(f.id)}
                      className="h-7 w-7 text-neutral-500 hover:text-red-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {f.subject && (
                  <div className="text-[13px] font-semibold text-neutral-100 mb-1">{f.subject}</div>
                )}
                {f.rating != null && (
                  <div className="mb-1 text-[11px] text-amber-400">
                    {"★".repeat(f.rating)}
                    <span className="text-neutral-600">{"★".repeat(5 - f.rating)}</span>
                    <span className="ml-1 text-neutral-500">{f.rating}/5</span>
                  </div>
                )}
                <p className="whitespace-pre-wrap text-neutral-200 leading-relaxed">{f.message}</p>
                {f.attachments && f.attachments.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-neutral-800">
                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mb-2">
                      <Paperclip className="h-3 w-3" />
                      {f.attachments.length} attachment{f.attachments.length > 1 ? "s" : ""}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {f.attachments.map((a) => {
                        const isImage = (a.mime_type ?? "").startsWith("image/");
                        return (
                          <button
                            key={a.id}
                            onClick={() => openAttachment(a.path)}
                            className="inline-flex items-center gap-1.5 rounded border border-neutral-800 bg-neutral-950/60 px-2 py-1 text-[11px] text-neutral-300 hover:border-neutral-600 hover:text-neutral-100"
                            title={`${a.name}${a.size ? ` · ${formatBytes(a.size)}` : ""}`}
                          >
                            {isImage ? (
                              <ImageIcon className="h-3 w-3 text-neutral-500" />
                            ) : (
                              <FileText className="h-3 w-3 text-neutral-500" />
                            )}
                            <span className="max-w-[180px] truncate">{a.name}</span>
                            {a.size ? (
                              <span className="text-neutral-600 tabular-nums">{formatBytes(a.size)}</span>
                            ) : null}
                            <Download className="h-3 w-3 text-neutral-600" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
  );
}

function FilterPill({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`h-7 px-2.5 rounded text-[11px] border capitalize transition-colors ${
        active
          ? "bg-neutral-100 text-neutral-900 border-neutral-100"
          : "border-neutral-800 text-neutral-400 hover:text-neutral-100 hover:border-neutral-600"
      }`}
    >
      {label}
    </button>
  );
}
