import { useEffect, useRef, useState } from "react";
import {
  Loader2,
  MessageCircle,
  Bug,
  Sparkles,
  FileText,
  Star,
  Paperclip,
  X,
  Image as ImageIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

const MAX_MESSAGE = 2000;
const MAX_SUBJECT = 120;
const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_TYPES =
  "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,application/zip,video/mp4,video/quicktime";

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

type Category = "general" | "bug" | "feature" | "other";

const CATEGORIES: {
  value: Category;
  label: string;
  description: string;
  icon: typeof MessageCircle;
}[] = [
  { value: "general", label: "General", description: "Share an impression or a question", icon: MessageCircle },
  { value: "bug", label: "Bug", description: "Something is broken or behaves oddly", icon: Bug },
  { value: "feature", label: "Feature request", description: "An idea to make Sotas better", icon: Sparkles },
  { value: "other", label: "Other", description: "Anything else you want to tell us", icon: FileText },
];

export function FeedbackButton() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("sotas:open-feedback", handler);
    return () => window.removeEventListener("sotas:open-feedback", handler);
  }, []);

  const reset = () => {
    setCategory("general");
    setSubject("");
    setMessage("");
    setRating(0);
    setHoverRating(0);
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFilesChosen = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    const accepted: File[] = [];
    for (const f of incoming) {
      if (f.size > MAX_FILE_SIZE) {
        toast({
          title: `${f.name} is too large`,
          description: `Max ${formatBytes(MAX_FILE_SIZE)} per file`,
          variant: "destructive",
        });
        continue;
      }
      accepted.push(f);
    }
    setFiles((prev) => {
      const merged = [...prev, ...accepted];
      if (merged.length > MAX_FILES) {
        toast({
          title: `Up to ${MAX_FILES} attachments`,
          description: "Extra files were ignored.",
          variant: "destructive",
        });
        return merged.slice(0, MAX_FILES);
      }
      return merged;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (idx: number) =>
    setFiles((prev) => prev.filter((_, i) => i !== idx));

  const handleSubmit = async () => {
    const trimmedMessage = message.trim();
    const trimmedSubject = subject.trim();
    if (!trimmedMessage) {
      toast({ title: "Please describe your feedback", variant: "destructive" });
      return;
    }
    if (trimmedMessage.length > MAX_MESSAGE) {
      toast({ title: `Description must be under ${MAX_MESSAGE} characters`, variant: "destructive" });
      return;
    }
    if (trimmedSubject.length > MAX_SUBJECT) {
      toast({ title: `Subject must be under ${MAX_SUBJECT} characters`, variant: "destructive" });
      return;
    }
    if (!user) {
      toast({ title: "You must be signed in", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const { data: inserted, error } = await supabase
      .from("feedback")
      .insert({
        user_id: user.id,
        email: user.email ?? null,
        category,
        subject: trimmedSubject || null,
        rating: rating > 0 ? rating : null,
        message: trimmedMessage,
        page_url: typeof window !== "undefined" ? window.location.pathname : null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      setSubmitting(false);
      toast({ title: "Could not send feedback", description: error?.message, variant: "destructive" });
      return;
    }

    // Upload attachments (best-effort: report failures but keep feedback)
    let uploadErrors = 0;
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
      const path = `${user.id}/${inserted.id}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from("feedback-attachments")
        .upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (upErr) {
        uploadErrors += 1;
        continue;
      }
      const { error: metaErr } = await supabase.from("feedback_attachments").insert({
        feedback_id: inserted.id,
        user_id: user.id,
        path,
        name: file.name,
        size: file.size,
        mime_type: file.type || null,
      });
      if (metaErr) uploadErrors += 1;
    }

    setSubmitting(false);
    if (uploadErrors > 0) {
      toast({
        title: "Feedback sent",
        description: `${uploadErrors} attachment(s) failed to upload.`,
      });
    } else {
      toast({ title: "Thanks for your feedback!", description: "We read every message." });
    }
    reset();
    setOpen(false);
  };



  const displayedRating = hoverRating || rating;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        title="Send feedback"
        aria-label="Send feedback"
      >
        <MessageCircle className="h-4 w-4" />
      </button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Send feedback</DialogTitle>
            <DialogDescription>
              Help us improve Sotas. Pick a category, leave a rating, and describe what's on your mind.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-1">
            {/* Category */}
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Category</Label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon;
                  const active = category === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setCategory(c.value)}
                      className={cn(
                        "flex items-start gap-2 rounded-lg border p-2.5 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/60",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 mt-0.5 shrink-0",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-tight">{c.label}</div>
                        <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                          {c.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rating */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Rate your experience
                </Label>
                {rating > 0 && (
                  <button
                    type="button"
                    onClick={() => setRating(0)}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div
                className="flex items-center gap-1"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    onMouseEnter={() => setHoverRating(n)}
                    className="p-1 rounded transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                    aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
                  >
                    <Star
                      className={cn(
                        "h-6 w-6 transition-colors",
                        n <= displayedRating
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/40",
                      )}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                  {displayedRating > 0 ? `${displayedRating}/5` : "Optional"}
                </span>
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-1.5">
              <Label htmlFor="feedback-subject" className="text-xs uppercase tracking-wide text-muted-foreground">
                Subject <span className="normal-case text-[10px] text-muted-foreground/70">(optional)</span>
              </Label>
              <Input
                id="feedback-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Short summary"
                maxLength={MAX_SUBJECT}
                className="h-9"
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="feedback-message" className="text-xs uppercase tracking-wide text-muted-foreground">
                Description
              </Label>
              <Textarea
                id="feedback-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  category === "bug"
                    ? "Steps to reproduce, what you expected, what happened…"
                    : category === "feature"
                      ? "Describe the idea and how it would help your workflow…"
                      : "Tell us more — the more context, the better."
                }
                maxLength={MAX_MESSAGE}
                rows={6}
                autoFocus
              />
              <div className="text-[10px] text-muted-foreground text-right tabular-nums">
                {message.length}/{MAX_MESSAGE}
              </div>
            </div>

            {/* Attachments */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Attachments <span className="normal-case text-[10px] text-muted-foreground/70">(optional)</span>
                </Label>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {files.length}/{MAX_FILES}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_TYPES}
                className="hidden"
                onChange={(e) => handleFilesChosen(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={files.length >= MAX_FILES}
                className={cn(
                  "w-full flex items-center justify-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-3 py-3 text-xs text-muted-foreground transition-colors",
                  files.length >= MAX_FILES
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:bg-muted/60 hover:text-foreground hover:border-primary/40",
                )}
              >
                <Paperclip className="h-3.5 w-3.5" />
                {files.length === 0 ? "Add screenshots, logs or files" : "Add more files"}
                <span className="text-[10px] text-muted-foreground/70">
                  · max {formatBytes(MAX_FILE_SIZE)} each
                </span>
              </button>
              {files.length > 0 && (
                <ul className="space-y-1.5">
                  {files.map((f, i) => (
                    <li
                      key={`${f.name}-${i}`}
                      className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded bg-muted text-muted-foreground shrink-0">
                        {f.type.startsWith("image/") ? (
                          <ImageIcon className="h-3.5 w-3.5" />
                        ) : (
                          <FileText className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{f.name}</div>
                        <div className="text-[10px] text-muted-foreground tabular-nums">
                          {formatBytes(f.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(i)}
                        disabled={submitting}
                        className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                        aria-label={`Remove ${f.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting || !message.trim()}>
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Send feedback
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
