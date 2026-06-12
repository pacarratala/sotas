import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  DndContext, DragEndEvent, PointerSensor, useSensor, useSensors, closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext, useSortable, verticalListSortingStrategy, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  ChevronRight, GripVertical, Plus, Trash2, ChevronDown, ChevronUp,
} from "lucide-react";
import {
  TEMPLATE_ICONS,
  DEFAULT_TEMPLATE_ICON,
  FallbackTemplateIcon,
} from "@/lib/template-icons";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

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


type Priority = "low" | "medium" | "high";
type DefaultStatus = "todo" | "on_hold" | "in_progress";

interface DraftChecklistItem {
  id: string; // local-only id
  title: string;
  sort_order: number;
}

interface DraftTask {
  id: string; // local id (uuid or existing)
  title: string;
  description: string;
  priority: Priority;
  default_status: DefaultStatus;
  due_offset_days: number;
  sub_project_label: string;
  sort_order: number;
  checklist: DraftChecklistItem[];
  expanded?: boolean;
  errors?: { title?: string; offset?: string };
}

const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID()
  : Math.random().toString(36).slice(2));

export default function TemplateEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: existing, isLoading } = useQuery({
    queryKey: ["template-editor", id],
    enabled: !isNew && !!id,
    queryFn: async () => {
      const [{ data: tpl, error: tErr }, { data: tasks, error: ttErr }] = await Promise.all([
        supabase.from("templates").select("*").eq("id", id!).single(),
        supabase.from("template_tasks").select("*").eq("template_id", id!).order("sort_order"),
      ]);
      if (tErr) throw tErr;
      if (ttErr) throw ttErr;
      const taskIds = (tasks ?? []).map((t: any) => t.id);
      let checklistByTaskId = new Map<string, any[]>();
      if (taskIds.length > 0) {
        const { data: items, error: ciErr } = await (supabase as any)
          .from("template_task_checklist_items")
          .select("*")
          .in("template_task_id", taskIds)
          .order("sort_order", { ascending: true });
        if (ciErr) throw ciErr;
        for (const it of (items ?? []) as any[]) {
          const arr = checklistByTaskId.get(it.template_task_id) ?? [];
          arr.push(it);
          checklistByTaskId.set(it.template_task_id, arr);
        }
      }
      return { tpl, tasks: tasks ?? [], checklistByTaskId };
    },
  });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [color, setColor] = useState<string>("indigo");
  const [icon, setIcon] = useState<string>(DEFAULT_TEMPLATE_ICON);
  const [tasks, setTasks] = useState<DraftTask[]>([]);
  const [groupByLabel, setGroupByLabel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const initialSnapshotRef = useRef<string>("");

  // Load existing into state
  useEffect(() => {
    if (existing?.tpl) {
      const t = existing.tpl;
      const isOwn = t.origin === "custom" && t.owner_id === user?.id;
      if (!isOwn) {
        toast.error("You can only edit your own custom templates");
        navigate("/templates");
        return;
      }
      setName(t.name);
      setDescription(t.description ?? "");
      setCategory(t.category);
      setColor(t.color);
      setIcon(t.icon);
      const ts: DraftTask[] = (existing.tasks ?? []).map((row: any) => ({
        id: row.id,
        title: row.title,
        description: row.description ?? "",
        priority: row.priority,
        default_status: row.default_status,
        due_offset_days: row.due_offset_days,
        sub_project_label: row.sub_project_label ?? "",
        sort_order: row.sort_order,
        checklist: ((existing as any).checklistByTaskId?.get(row.id) ?? []).map((it: any) => ({
          id: it.id,
          title: it.title,
          sort_order: it.sort_order,
        })),
      }));
      setTasks(ts);
      initialSnapshotRef.current = JSON.stringify({
        name: t.name, description: t.description ?? "", category: t.category,
        color: t.color, icon: t.icon, tasks: ts,
      });
    } else if (isNew) {
      initialSnapshotRef.current = JSON.stringify({
        name: "", description: "", category: "other", color: "indigo", icon: DEFAULT_TEMPLATE_ICON, tasks: [],
      });
    }
  }, [existing, isNew, user?.id]);

  // Dirty check
  const isDirty = useMemo(() => {
    const cur = JSON.stringify({ name, description, category, color, icon, tasks });
    return cur !== initialSnapshotRef.current;
  }, [name, description, category, color, icon, tasks]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const distinctLabels = useMemo(() => {
    const s = new Set<string>();
    for (const t of tasks) if (t.sub_project_label.trim()) s.add(t.sub_project_label.trim());
    return Array.from(s);
  }, [tasks]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setTasks((prev) => {
      const oldIdx = prev.findIndex((t) => t.id === active.id);
      const newIdx = prev.findIndex((t) => t.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      const reordered = arrayMove(prev, oldIdx, newIdx);
      return reordered.map((t, i) => ({ ...t, sort_order: (i + 1) * 10 }));
    });
  };

  const addTask = () => {
    setTasks((prev) => [
      ...prev,
      {
        id: uuid(),
        title: "",
        description: "",
        priority: "medium",
        default_status: "todo",
        due_offset_days: 0,
        sub_project_label: "",
        sort_order: (prev.length + 1) * 10,
        checklist: [],
      },
    ]);
  };

  const updateTask = (taskId: string, patch: Partial<DraftTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
  };

  const removeTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const validate = (): boolean => {
    let ok = true;
    if (!name.trim()) { setNameError("Name is required"); ok = false; }
    else if (name.length > 80) { setNameError("Max 80 characters"); ok = false; }
    else setNameError(null);

    if (tasks.length === 0) { setTasksError("Add at least one task"); ok = false; }
    else setTasksError(null);

    setTasks((prev) => prev.map((t) => {
      const errors: DraftTask["errors"] = {};
      if (!t.title.trim()) { errors.title = "Required"; ok = false; }
      if (!Number.isInteger(t.due_offset_days)) { errors.offset = "Integer"; ok = false; }
      return { ...t, errors: Object.keys(errors).length ? errors : undefined };
    }));
    return ok;
  };

  const handleSave = async () => {
    if (!validate()) {
      toast.error("Please fix the errors before saving");
      return;
    }
    if (!user?.id) { toast.error("Not authenticated"); return; }
    setSaving(true);
    try {
      let templateId = id;
      if (isNew) {
        const { data: created, error } = await supabase
          .from("templates")
          .insert({
            owner_id: user.id,
            origin: "custom",
            name: name.trim().slice(0, 80),
            description: description.trim().slice(0, 300) || null,
            category, color, icon,
          })
          .select("id")
          .single();
        if (error || !created) throw error ?? new Error("Failed");
        templateId = created.id;
      } else {
        const { error } = await supabase
          .from("templates")
          .update({
            name: name.trim().slice(0, 80),
            description: description.trim().slice(0, 300) || null,
            category, color, icon,
          })
          .eq("id", id!);
        if (error) throw error;
        // Remove existing tasks (replace strategy)
        await supabase.from("template_tasks").delete().eq("template_id", id!);
      }

      const rows = tasks.map((t, i) => ({
        template_id: templateId!,
        title: t.title.trim().slice(0, 500),
        description: t.description.trim() || null,
        priority: t.priority,
        default_status: t.default_status,
        due_offset_days: Math.trunc(t.due_offset_days),
        sub_project_label: t.sub_project_label.trim() || null,
        sort_order: (i + 1) * 10,
      }));

      if (rows.length > 0) {
        const { data: insertedTpl, error } = await supabase
          .from("template_tasks")
          .insert(rows)
          .select("id");
        if (error) throw error;
        // Insert checklist items, mapped by index
        const checklistRows: Array<{ template_task_id: string; title: string; sort_order: number }> = [];
        tasks.forEach((t, idx) => {
          const newId = insertedTpl?.[idx]?.id as string | undefined;
          if (!newId) return;
          t.checklist.forEach((it, j) => {
            const title = it.title.trim();
            if (!title) return;
            checklistRows.push({
              template_task_id: newId,
              title: title.slice(0, 200),
              sort_order: (j + 1) * 10,
            });
          });
        });
        if (checklistRows.length > 0) {
          const { error: clErr } = await (supabase as any)
            .from("template_task_checklist_items")
            .insert(checklistRows);
          if (clErr) throw clErr;
        }
      }

      toast.success(isNew ? "Template created" : "Template saved");
      initialSnapshotRef.current = JSON.stringify({ name, description, category, color, icon, tasks });
      navigate("/templates");
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm("Discard unsaved changes?")) return;
    navigate("/templates");
  };

  const SelectedIcon = TEMPLATE_ICONS.find((p) => p.name === icon)?.Icon ?? FallbackTemplateIcon;

  if (!isNew && isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  }

  // Group tasks for display only
  const displayGroups = (() => {
    if (!groupByLabel) return [{ label: "", items: tasks }];
    const map = new Map<string, DraftTask[]>();
    for (const t of tasks) {
      const key = t.sub_project_label.trim() || "Ungrouped";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  })();

  return (
    <div className="flex-1 overflow-y-auto bg-background pb-24">
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3">
          <Link to="/templates" className="hover:text-foreground">Templates</Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-foreground">{isNew ? "New template" : name || "Edit"}</span>
        </nav>

        <h1 className="text-2xl font-semibold tracking-tight mb-6">
          {isNew ? "New template" : `Edit "${name}"`}
        </h1>

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
          {/* LEFT: metadata */}
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Name *</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 80))}
                maxLength={80}
                className={cn(nameError && "border-destructive")}
                placeholder="Template name"
              />
              {nameError && <p className="text-xs text-destructive mt-1">{nameError}</p>}
              <p className="text-[10px] text-muted-foreground mt-1">{name.length}/80</p>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Description</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 300))}
                maxLength={300}
                rows={3}
                placeholder="What is this template for?"
              />
              <p className="text-[10px] text-muted-foreground mt-1">{description.length}/300</p>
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

            <div>
              <label className="text-xs font-medium text-muted-foreground">Icon</label>
              <TooltipProvider delayDuration={150}>
                <div className="grid grid-cols-5 gap-1.5 mt-2">
                  {TEMPLATE_ICONS.map(({ name: n, Icon, label }) => {
                    return (
                      <div key={n} className="relative h-9 w-9">

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => setIcon(n)}
                              className={cn(
                                "h-9 w-9 rounded-md border flex items-center justify-center transition-colors",
                                icon === n
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border hover:border-primary/40 text-muted-foreground"
                              )}
                              aria-label={label}
                            >
                              <Icon className="h-4 w-4" stroke={1.75} />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="text-xs">
                            {label}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              </TooltipProvider>
            </div>


          </div>

          {/* RIGHT: tasks editor */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Tasks <span className="text-muted-foreground">({tasks.length})</span>
              </h2>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupByLabel}
                  onChange={(e) => setGroupByLabel(e.target.checked)}
                />
                Group by sub-project label
              </label>
            </div>

            {tasksError && <p className="text-xs text-destructive">{tasksError}</p>}

            {/* Sub-project label datalist for autocomplete */}
            <datalist id="sub-project-labels">
              {distinctLabels.map((l) => <option key={l} value={l} />)}
            </datalist>

            {displayGroups.map((group, gi) => (
              <div key={group.label || `g-${gi}`}>
                {groupByLabel && (
                  <h4 className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-2 mt-3">
                    {group.label || "Ungrouped"}
                  </h4>
                )}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={group.items.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-1.5">
                      {group.items.map((t) => (
                        <TaskRow
                          key={t.id}
                          task={t}
                          onUpdate={(patch) => updateTask(t.id, patch)}
                          onRemove={() => removeTask(t.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            ))}

            <button
              type="button"
              onClick={addTask}
              className="w-full mt-2 py-3 rounded-md border-2 border-dashed border-border text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors flex items-center justify-center gap-2"
            >
              <Plus className="h-4 w-4" /> Add task
            </button>
          </div>
        </div>
      </div>

      {/* Sticky bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur border-t border-border z-40">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            {isDirty ? "Unsaved changes" : "All changes saved"}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleCancel} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskRow({
  task, onUpdate, onRemove,
}: {
  task: DraftTask;
  onUpdate: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border border-border rounded-md bg-card"
    >
      <div className="flex items-center gap-2 p-2">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground p-1"
          aria-label="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Input
          value={task.title}
          onChange={(e) => onUpdate({ title: e.target.value })}
          placeholder="Task title"
          className={cn("h-8 flex-1 text-sm", task.errors?.title && "border-destructive")}
        />
        <Input
          list="sub-project-labels"
          value={task.sub_project_label}
          onChange={(e) => onUpdate({ sub_project_label: e.target.value })}
          placeholder="Sub-project"
          className="h-8 w-32 text-xs"
        />
        <Select value={task.priority} onValueChange={(v: Priority) => onUpdate({ priority: v })}>
          <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="high">High</SelectItem>
          </SelectContent>
        </Select>
        <Select value={task.default_status} onValueChange={(v: DefaultStatus) => onUpdate({ default_status: v })}>
          <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todo">To do</SelectItem>
            <SelectItem value="on_hold">On hold</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="number"
          value={task.due_offset_days}
          onChange={(e) => onUpdate({ due_offset_days: parseInt(e.target.value || "0", 10) })}
          className={cn("h-8 w-16 text-xs tabular-nums", task.errors?.offset && "border-destructive")}
          title="Days offset from anchor"
        />
        <button
          type="button"
          onClick={() => onUpdate({ expanded: !task.expanded })}
          className="p-1 text-muted-foreground hover:text-foreground flex items-center gap-1"
          aria-label={task.expanded ? "Collapse" : "Expand"}
        >
          {task.checklist.length > 0 && !task.expanded && (
            <span className="text-[10px] tabular-nums rounded-sm bg-secondary px-1 py-0.5">
              {task.checklist.length} item{task.checklist.length === 1 ? "" : "s"}
            </span>
          )}
          {task.expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="p-1 text-muted-foreground hover:text-destructive"
          aria-label="Remove task"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {task.expanded && (
        <div className="px-2 pb-3 pl-10 space-y-2">
          <Textarea
            value={task.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="Task description (optional)"
            rows={2}
            className="text-xs"
          />
          <div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1">
              Checklist ({task.checklist.length})
            </div>
            <div className="space-y-1">
              {task.checklist.map((it, idx) => (
                <div key={it.id} className="flex items-center gap-1.5">
                  <span className="text-muted-foreground text-xs">☐</span>
                  <Input
                    value={it.title}
                    onChange={(e) => {
                      const next = [...task.checklist];
                      next[idx] = { ...it, title: e.target.value.slice(0, 200) };
                      onUpdate({ checklist: next });
                    }}
                    placeholder="Checklist item"
                    className="h-7 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = task.checklist.filter((x) => x.id !== it.id);
                      onUpdate({ checklist: next });
                    }}
                    className="p-1 text-muted-foreground hover:text-destructive"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const id = typeof crypto !== "undefined" && "randomUUID" in crypto
                    ? crypto.randomUUID()
                    : Math.random().toString(36).slice(2);
                  onUpdate({
                    checklist: [
                      ...task.checklist,
                      { id, title: "", sort_order: (task.checklist.length + 1) * 10 },
                    ],
                  });
                }}
                className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 py-1"
              >
                <Plus className="h-3 w-3" /> Add item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
