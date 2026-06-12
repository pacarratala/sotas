import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  { value: "seo", label: "SEO" },
  { value: "content", label: "Content" },
  { value: "marketing", label: "Marketing" },
  { value: "onboarding", label: "Onboarding" },
  { value: "audit", label: "Audit" },
  { value: "reporting", label: "Reporting" },
  { value: "other", label: "Other" },
] as const;

const COLOR_NAMES = ["indigo", "pink", "amber", "teal", "emerald", "sky", "violet", "rose"] as const;
const COLOR_SWATCH: Record<string, string> = {
  indigo: "#6366f1", pink: "#ec4899", amber: "#f59e0b", teal: "#14b8a6",
  emerald: "#10b981", sky: "#0ea5e9", violet: "#8b5cf6", rose: "#f43f5e",
};

interface ProjectTask {
  id: string;
  title: string;
  description: string | null;
  priority: number;
  status: string;
  scheduled_date: string | null;
  project_id: string | null;
}

interface ProjectInfo {
  id: string;
  name: string;
  color: string;
}

const NUM_TO_PRIORITY = (n: number): "low" | "medium" | "high" =>
  n >= 3 ? "high" : n === 2 ? "medium" : "low";

const STATUS_TO_DEFAULT = (s: string): "todo" | "on_hold" | "in_progress" =>
  s === "on_hold" ? "on_hold" : s === "in_progress" ? "in_progress" : "todo";

function nearestColorName(hex: string): string {
  // crude — just default to indigo
  const cleaned = (hex || "").toLowerCase();
  for (const [name, ref] of Object.entries(COLOR_SWATCH)) {
    if (ref.toLowerCase() === cleaned) return name;
  }
  return "indigo";
}

export function SaveAsTemplateDialog({
  open,
  projectId,
  onClose,
}: {
  open: boolean;
  projectId: string | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["save-as-template", projectId],
    enabled: open && !!projectId,
    queryFn: async () => {
      const [{ data: proj }, { data: subs }] = await Promise.all([
        supabase.from("projects").select("id,name,color").eq("id", projectId!).single(),
        supabase.from("projects").select("id,name").eq("parent_id", projectId!).eq("archived", false),
      ]);
      const projectIds = [projectId!, ...((subs ?? []).map((s) => s.id))];
      const { data: allTasks } = await supabase
        .from("tasks")
        .select("id,title,description,priority,status,scheduled_date,project_id")
        .eq("archived", false)
        .in("project_id", projectIds);
      return {
        project: proj as ProjectInfo | null,
        subs: (subs ?? []) as { id: string; name: string }[],
        tasks: (allTasks ?? []) as ProjectTask[],
      };
    },
  });

  const project = data?.project ?? null;
  const subs = data?.subs ?? [];
  const tasks = data?.tasks ?? [];

  const subNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of subs) m.set(s.id, s.name);
    return m;
  }, [subs]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [color, setColor] = useState<string>("indigo");
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  // Initialize once project loads
  useEffect(() => {
    if (open && project) {
      setName(`${project.name} template`.slice(0, 80));
      setDescription("");
      setCategory("other");
      setColor(nearestColorName(project.color));
    }
  }, [open, project?.id]);

  useEffect(() => {
    if (open && tasks.length > 0) {
      const next: Record<string, boolean> = {};
      for (const t of tasks) next[t.id] = true;
      setIncluded(next);
    }
  }, [open, tasks.length]);

  const includedTasks = tasks.filter((t) => included[t.id]);

  // Compute offsets relative to earliest due date among included
  const earliestDue = useMemo(() => {
    const dates = includedTasks
      .map((t) => t.scheduled_date)
      .filter((d): d is string => !!d)
      .sort();
    return dates[0] ?? null;
  }, [includedTasks]);

  const computeOffset = (t: ProjectTask): number => {
    if (!t.scheduled_date || !earliestDue) return 0;
    const a = new Date(t.scheduled_date + "T00:00:00");
    const b = new Date(earliestDue + "T00:00:00");
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    if (includedTasks.length === 0) {
      toast.error("Select at least one task");
      return;
    }
    setSaving(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) throw new Error("Not authenticated");

      const { data: tpl, error } = await supabase
        .from("templates")
        .insert({
          owner_id: uid,
          origin: "custom",
          name: name.trim().slice(0, 80),
          description: description.trim().slice(0, 300) || null,
          category,
          color,
          icon: "template",
        })
        .select("id")
        .single();
      if (error || !tpl) throw error ?? new Error("Failed to create template");

      const rows = includedTasks.map((t, idx) => ({
        template_id: tpl.id as string,
        title: t.title.slice(0, 500),
        description: t.description,
        priority: NUM_TO_PRIORITY(t.priority),
        default_status: STATUS_TO_DEFAULT(t.status),
        due_offset_days: computeOffset(t),
        sub_project_label: t.project_id && t.project_id !== projectId
          ? subNameById.get(t.project_id) ?? null
          : null,
        sort_order: (idx + 1) * 10,
      }));

      if (rows.length > 0) {
        const { error: tErr } = await supabase.from("template_tasks").insert(rows);
        if (tErr) {
          await supabase.from("templates").delete().eq("id", tpl.id);
          throw tErr;
        }
      }

      toast.success("Template saved");
      qc.invalidateQueries({ queryKey: ["templates"] });
      qc.invalidateQueries({ queryKey: ["template-task-counts"] });
      onClose();
      navigate(`/templates?open=${tpl.id}`);
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            Save {project ? `'${project.name}'` : "project"} as template
          </DialogTitle>
        </DialogHeader>

        {isLoading || !project ? (
          <div className="py-8 text-sm text-muted-foreground text-center">Loading…</div>
        ) : (
          <div className="flex-1 overflow-y-auto -mx-6 px-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs font-medium text-muted-foreground">Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} maxLength={80} />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-medium text-muted-foreground">Description</label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, 300))}
                  maxLength={300}
                  rows={2}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Category</label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Color</label>
                <div className="flex gap-1.5 mt-2 flex-wrap">
                  {COLOR_NAMES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={cn(
                        "h-7 w-7 rounded-md border-2 transition-all",
                        color === c ? "border-foreground scale-110" : "border-transparent"
                      )}
                      style={{ background: COLOR_SWATCH[c] }}
                      aria-label={c}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium">Tasks to include ({includedTasks.length}/{tasks.length})</h4>
                <p className="text-[11px] text-muted-foreground">
                  Offsets are computed relative to the earliest due date in your selection.
                </p>
              </div>
              {tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">No tasks in this project.</p>
              ) : (
                <div className="border border-border rounded-md max-h-[300px] overflow-y-auto divide-y">
                  {tasks.map((t) => {
                    const checked = !!included[t.id];
                    const subLabel = t.project_id && t.project_id !== projectId
                      ? subNameById.get(t.project_id) ?? null
                      : null;
                    return (
                      <label key={t.id} className="flex items-start gap-3 p-2.5 hover:bg-muted/40 cursor-pointer">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => setIncluded((s) => ({ ...s, [t.id]: !!v }))}
                          className="mt-0.5"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate">{t.title}</div>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                            {subLabel && <span className="px-1.5 py-0.5 rounded bg-muted">{subLabel}</span>}
                            <span>{NUM_TO_PRIORITY(t.priority)}</span>
                            <span>·</span>
                            <span>{STATUS_TO_DEFAULT(t.status)}</span>
                            {checked && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">offset {computeOffset(t)}d</span>
                              </>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving || isLoading}>
            {saving ? "Saving…" : "Save template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Global mount: listens for `sotas:save-as-template` events and shows the dialog. */
export function SaveAsTemplateMount() {
  const [projectId, setProjectId] = useState<string | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { projectId?: string } | undefined;
      if (detail?.projectId) setProjectId(detail.projectId);
    };
    window.addEventListener("sotas:save-as-template", handler);
    return () => window.removeEventListener("sotas:save-as-template", handler);
  }, []);
  return (
    <SaveAsTemplateDialog
      open={!!projectId}
      projectId={projectId}
      onClose={() => setProjectId(null)}
    />
  );
}
