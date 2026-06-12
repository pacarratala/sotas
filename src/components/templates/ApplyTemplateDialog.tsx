import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Briefcase, CalendarIcon, Check, CheckCircle2, Home, Loader2, Plus, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { resolveWsIcon } from "@/lib/workspaceIcons";
import { useProjects, PROJECT_COLORS } from "@/hooks/useProjects";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import {
  type ApplyTarget,
  type ApplicationPreview,
  type ApplyCustomizations,
  type TaskCustomization,
  type AdditionalTask,
  type AppliedSummary,
  previewTemplateApplication,
  applyTemplate,
  undoTemplateApplication,
  offsetDate,
} from "@/lib/template-application";
import {
  type Frequency,
  computeNextRunAt,
  createSchedule,
  formatScheduleDate,
} from "@/lib/template-schedules";
import { ChevronDown, ChevronRight } from "lucide-react";

interface TemplateForApply {
  id: string;
  name: string;
  color: string;
}

interface Props {
  template: TemplateForApply | null;
  open: boolean;
  onClose: () => void;
}

// Map Sotas template palette names → hex value used by projects table
const TEMPLATE_COLOR_TO_HEX: Record<string, string> = {
  indigo: "#818CF8",
  pink: "#F472B6",
  amber: "#FBBF24",
  teal: "#2DD4BF",
  emerald: "#34D399",
  sky: "#38BDF8",
  violet: "#A78BFA",
  rose: "#FB7185",
  purple: "#A78BFA",
  coral: "#FB7185",
};

const colorNameToHex = (name: string) =>
  TEMPLATE_COLOR_TO_HEX[name.toLowerCase()] ?? "#818CF8";

const PRIORITY_PILL: Record<string, string> = {
  low: "bg-blue-50 text-blue-700",
  medium: "bg-amber-50 text-amber-700",
  high: "bg-red-50 text-red-700",
};

const STATUS_LABEL: Record<string, string> = {
  todo: "To do",
  on_hold: "On hold",
  in_progress: "In progress",
};

type Mode = "new" | "existing";

export function ApplyTemplateDialog({ template, open, onClose }: Props) {
  const { user } = useAuth();
  const { workspace: activeWorkspace, customWorkspaces } = useWorkspace();
  const { projects } = useProjects(user?.id ?? null);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const isValidWorkspace = (w: string) =>
    w === "personal" || w === "work" || w.startsWith("ws_");
  const defaultWorkspace = isValidWorkspace(activeWorkspace) && activeWorkspace !== "all"
    ? activeWorkspace
    : "work";

  const [mode, setMode] = useState<Mode>("new");
  const [clientName, setClientName] = useState("");
  const [color, setColor] = useState<string>("#818CF8");
  const [workspace, setWorkspace] = useState<string>(defaultWorkspace);
  const [existingClientId, setExistingClientId] = useState("");
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [applying, setApplying] = useState(false);
  const [appliedResult, setAppliedResult] = useState<AppliedSummary | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [anchorDay, setAnchorDay] = useState<number>(1);

  // Customization state (Part B)
  const [customize, setCustomize] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, TaskCustomization>>({});
  const [additional, setAdditional] = useState<AdditionalTask[]>([]);

  // Reset state when opening with a different template
  useEffect(() => {
    if (open && template) {
      setMode("new");
      setClientName("");
      setColor(colorNameToHex(template.color));
      setWorkspace(defaultWorkspace);
      setExistingClientId("");
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      setAnchorDate(d);
      setScheduleOpen(false);
      setFrequency("monthly");
      setAnchorDay(1);
      setCustomize(false);
      setOverrides({});
      setAdditional([]);
      setAppliedResult(null);
      setConfirmUndo(false);
      setUndoing(false);
    }
  }, [open, template, defaultWorkspace]);


  // Reset anchor_day to a sensible default whenever frequency changes
  useEffect(() => {
    if (frequency === "weekly") setAnchorDay(0); // Mon
    else if (frequency === "monthly") setAnchorDay(1);
    else setAnchorDay(1);
  }, [frequency]);


  // Existing clients = ALL root projects across workspaces, grouped by workspace.
  // Templates are global, so users should be able to apply them to any client.
  const existingClients = useMemo(
    () =>
      projects
        .filter((p) => p.parent_id === null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [projects],
  );
  const existingClientsByWorkspace = useMemo(() => {
    const work = existingClients.filter((c) => c.workspace === "work");
    const personal = existingClients.filter((c) => c.workspace === "personal");
    return { work, personal };
  }, [existingClients]);


  // Build target object for preview
  const target: ApplyTarget | null = useMemo(() => {
    if (!template) return null;
    if (mode === "new") {
      return {
        kind: "new",
        name: clientName.trim() || "New client",
        color,
        workspace,
      };
    }
    if (!existingClientId) return null;
    return { kind: "existing", clientId: existingClientId };
  }, [template, mode, clientName, color, workspace, existingClientId]);

  // Preview query — refetches when target / anchor / template changes
  const { data: preview, isFetching: previewLoading } = useQuery<ApplicationPreview | null>({
    queryKey: [
      "apply-template-preview",
      template?.id,
      mode,
      mode === "existing" ? existingClientId : "",
      anchorDate.toISOString().slice(0, 10),
    ],
    enabled: open && !!template && !!target,
    queryFn: async () => {
      if (!template || !target) return null;
      return previewTemplateApplication(template.id, target, anchorDate);
    },
  });

  const distinctSubProjectCount =
    (preview?.newSubProjects.length ?? 0) + (preview?.reusedSubProjects.length ?? 0);

  const canApply =
    !!template &&
    !applying &&
    (mode === "new"
      ? clientName.trim().length > 0 && clientName.trim().length <= 60
      : !!existingClientId);

  const nextRunPreviewIso = useMemo(
    () => computeNextRunAt(frequency, anchorDay, new Date()),
    [frequency, anchorDay],
  );

  const canSchedule =
    !!template &&
    !!template.id &&
    (frequency === "weekly"
      ? anchorDay >= 0 && anchorDay <= 6
      : frequency === "monthly"
      ? anchorDay >= 1 && anchorDay <= 31
      : anchorDay >= 1 && anchorDay <= 90);

  // Build the customizations payload (only when toggle is on)
  const customizationsPayload: ApplyCustomizations | undefined = useMemo(() => {
    if (!customize) return undefined;
    return { perTask: overrides, additional };
  }, [customize, overrides, additional]);

  // Effective count for the live counter when customizing
  const effectiveCount = useMemo(() => {
    if (!preview) return 0;
    if (!customize) return preview.tasks.length;
    const kept = preview.tasks.filter((t) => overrides[t.id]?.include !== false).length;
    return kept + additional.length;
  }, [preview, customize, overrides, additional]);

  const effectiveSubProjectCount = useMemo(() => {
    if (!preview) return 0;
    if (!customize) return distinctSubProjectCount;
    const labels = new Set<string>();
    preview.tasks.forEach((t) => {
      if (overrides[t.id]?.include === false) return;
      const o = overrides[t.id];
      const lbl = o?.sub_project_label !== undefined ? o.sub_project_label : t.sub_project_label;
      if (lbl) labels.add(lbl.toLowerCase());
    });
    additional.forEach((a) => {
      if (a.sub_project_label) labels.add(a.sub_project_label.toLowerCase());
    });
    return labels.size;
  }, [preview, customize, overrides, additional, distinctSubProjectCount]);

  const handleApply = async (opts: { schedule: boolean }) => {
    if (!template || !target || !canApply) return;
    if (opts.schedule && !canSchedule) {
      toast.error("Pick a frequency and anchor day to schedule");
      return;
    }
    setApplying(true);
    try {
      const result = await applyTemplate(
        template.id,
        target,
        anchorDate,
        customizationsPayload,
      );

      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["template-schedules"] });
      qc.invalidateQueries({ queryKey: ["templates"] });

      if (opts.schedule && user) {
        await createSchedule({
          template_id: template.id,
          target_client_id: result.clientId,
          frequency,
          anchor_day: anchorDay,
          owner_id: user.id,
        });
        toast.success(
          `${result.createdTasksCount} tasks created · scheduled ${frequency}`,
        );
        onClose();
        navigate(`/clients/${result.clientId}`);
      } else {
        // Show in-dialog confirmation step with Undo option
        setAppliedResult(result.applied);
        setConfirmUndo(false);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Failed to apply template");
    } finally {
      setApplying(false);
    }
  };

  const handleKeep = () => {
    const id = appliedResult?.clientId;
    setAppliedResult(null);
    onClose();
    if (id) navigate(`/clients/${id}`);
  };

  const handleUndoClick = async () => {
    if (!appliedResult || undoing) return;
    if (!confirmUndo) {
      setConfirmUndo(true);
      // Auto-revert confirmation after 3s if user does nothing
      window.setTimeout(() => setConfirmUndo(false), 3000);
      return;
    }
    setUndoing(true);
    try {
      await undoTemplateApplication(appliedResult);
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Application undone — nothing was kept");
      setAppliedResult(null);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Could not fully undo (see console)");
    } finally {
      setUndoing(false);
      setConfirmUndo(false);
    }
  };


  const resetCustomizations = () => {
    setOverrides({});
    setAdditional([]);
  };

  const setOverride = (taskId: string, patch: TaskCustomization) => {
    setOverrides((prev) => ({ ...prev, [taskId]: { ...prev[taskId], ...patch } }));
  };



  if (!template) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        if (applying || undoing) return;
        if (appliedResult) {
          handleKeep();
          return;
        }
        onClose();
      }}
    >
      <DialogContent className="w-full h-[100dvh] max-w-none rounded-none border-0 sm:w-[calc(100%-2rem)] sm:max-w-4xl sm:h-auto sm:max-h-[88dvh] sm:rounded-lg sm:border overflow-hidden flex flex-col p-0 gap-0">
        <DialogHeader className="px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1rem)" }}>
          <DialogTitle className="text-base sm:text-lg pr-8">
            {appliedResult ? "Template applied" : `Apply template — ${template.name}`}
          </DialogTitle>
        </DialogHeader>

        {appliedResult ? (
          <PostApplyConfirmation
            applied={appliedResult}
            templateName={template.name}
            confirmUndo={confirmUndo}
            undoing={undoing}
            onKeep={handleKeep}
            onUndo={handleUndoClick}
            onCancelConfirm={() => setConfirmUndo(false)}
          />
        ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 overflow-y-auto md:overflow-hidden">
          {/* Left column — form */}
          <div className="md:overflow-y-auto p-4 sm:p-6 space-y-6 border-b md:border-b-0 md:border-r border-border">
            {/* Step A — Target */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Target
              </h3>
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="new" id="target-new" />
                  <Label htmlFor="target-new" className="cursor-pointer text-sm font-normal">
                    Create a new client
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="existing" id="target-existing" />
                  <Label htmlFor="target-existing" className="cursor-pointer text-sm font-normal">
                    Add to existing client
                  </Label>
                </div>
              </RadioGroup>

              {mode === "new" ? (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="client-name" className="text-xs">
                      Client name
                    </Label>
                    <Input
                      id="client-name"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value.slice(0, 60))}
                      placeholder="Acme Corp"
                      maxLength={60}
                      autoFocus
                    />
                    <p className="text-[10px] text-muted-foreground">
                      {clientName.length}/60
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Color</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColor(c)}
                          className={cn(
                            "h-6 w-6 rounded-full border-2 flex items-center justify-center transition-all",
                            color === c
                              ? "border-foreground scale-110"
                              : "border-transparent hover:scale-110",
                          )}
                          style={{ backgroundColor: c }}
                          aria-label={`Color ${c}`}
                        >
                          {color === c && <Check className="h-3 w-3 text-white" />}
                        </button>
                      ))}
                      {/* Also include the template's mapped color if not already in palette */}
                      {!PROJECT_COLORS.includes(color) && (
                        <button
                          type="button"
                          onClick={() => setColor(color)}
                          className="h-6 w-6 rounded-full border-2 border-foreground scale-110 flex items-center justify-center"
                          style={{ backgroundColor: color }}
                        >
                          <Check className="h-3 w-3 text-white" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Workspace</Label>
                    <Select value={workspace} onValueChange={setWorkspace}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="work">
                          <span className="inline-flex items-center gap-2">
                            <Briefcase className="h-3.5 w-3.5" /> Work
                          </span>
                        </SelectItem>
                        <SelectItem value="personal">
                          <span className="inline-flex items-center gap-2">
                            <Home className="h-3.5 w-3.5" /> Personal
                          </span>
                        </SelectItem>
                        {customWorkspaces.length > 0 && (
                          <>
                            <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Custom
                            </div>
                            {customWorkspaces.map((ws) => {
                              const Icon = resolveWsIcon(ws.icon);
                              return (
                                <SelectItem key={ws.id} value={ws.id}>
                                  <span className="inline-flex items-center gap-2">
                                    <Icon className="h-3.5 w-3.5" style={{ color: ws.color }} />
                                    <span className="truncate">{ws.name}</span>
                                  </span>
                                </SelectItem>
                              );
                            })}
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Client</Label>
                    <Select value={existingClientId} onValueChange={setExistingClientId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a client…" />
                      </SelectTrigger>
                      <SelectContent>
                        {existingClients.length === 0 ? (
                          <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                            No clients yet
                          </div>
                        ) : (
                          <>
                            {existingClientsByWorkspace.work.length > 0 && (
                              <>
                                <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                  Work
                                </div>
                                {existingClientsByWorkspace.work.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className="h-2.5 w-2.5 rounded-full"
                                        style={{ backgroundColor: c.color }}
                                      />
                                      {c.name}
                                    </span>
                                  </SelectItem>
                                ))}
                              </>
                            )}
                            {existingClientsByWorkspace.personal.length > 0 && (
                              <>
                                <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                  Personal
                                </div>
                                {existingClientsByWorkspace.personal.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className="h-2.5 w-2.5 rounded-full"
                                        style={{ backgroundColor: c.color }}
                                      />
                                      {c.name}
                                    </span>
                                  </SelectItem>
                                ))}
                              </>
                            )}
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>


                  {existingClientId && preview && preview.newSubProjects.length > 0 && (
                    <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {preview.newSubProjects.length} new sub-project
                        {preview.newSubProjects.length === 1 ? "" : "s"} will be created:
                      </span>{" "}
                      {preview.newSubProjects.join(", ")}
                      {preview.reusedSubProjects.length > 0 && (
                        <span className="block mt-1">
                          Reusing existing: {preview.reusedSubProjects.join(", ")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

            </section>

            {/* Schedule recurrence (works for both new and existing clients) */}
            <section className="space-y-2">
              <div className="rounded-md border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setScheduleOpen((o) => !o)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/40 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    {scheduleOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    Schedule this template to recur
                  </span>
                  <span className="text-[10px] text-muted-foreground font-normal">
                    optional
                  </span>
                </button>
                {scheduleOpen && (
                  <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Frequency</Label>
                      <Select
                        value={frequency}
                        onValueChange={(v) => setFrequency(v as Frequency)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                          <SelectItem value="quarterly">Quarterly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {frequency === "weekly" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Day of week</Label>
                        <div className="flex flex-wrap gap-1">
                          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                            (d, i) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setAnchorDay(i)}
                                className={cn(
                                  "px-2 py-1 rounded-md text-[11px] font-medium border transition-colors",
                                  anchorDay === i
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-card text-muted-foreground border-border hover:text-foreground",
                                )}
                              >
                                {d}
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {frequency === "monthly" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Day of the month</Label>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={anchorDay}
                          onChange={(e) =>
                            setAnchorDay(
                              Math.max(1, Math.min(31, Number(e.target.value) || 1)),
                            )
                          }
                          className="h-8 text-xs w-24"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          If the month is shorter, the last day will be used.
                        </p>
                      </div>
                    )}

                    {frequency === "quarterly" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Day of the quarter</Label>
                        <Input
                          type="number"
                          min={1}
                          max={90}
                          value={anchorDay}
                          onChange={(e) =>
                            setAnchorDay(
                              Math.max(1, Math.min(90, Number(e.target.value) || 1)),
                            )
                          }
                          className="h-8 text-xs w-24"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Quarters start on Jan 1, Apr 1, Jul 1, Oct 1.
                        </p>
                      </div>
                    )}

                    <div className="text-[11px] text-muted-foreground">
                      Will next run on{" "}
                      <span className="font-medium text-foreground">
                        {formatScheduleDate(nextRunPreviewIso)}
                      </span>
                      .
                    </div>
                  </div>
                )}
              </div>
            </section>


            {/* Step B — Anchor date */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Start date
              </h3>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !anchorDate && "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(anchorDate, "PPP")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={anchorDate}
                    onSelect={(d) => {
                      if (d) {
                        const x = new Date(d);
                        x.setHours(0, 0, 0, 0);
                        setAnchorDate(x);
                      }
                    }}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                All task due dates will be calculated from this date using the template's offsets.
              </p>
            </section>

            {/* Step B.5 — Customize toggle */}
            <section className="space-y-2 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="customize-toggle" className="text-sm font-medium cursor-pointer">
                    Customize tasks before applying
                  </Label>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Skip, edit, or remove tasks just for this application. The template stays untouched.
                  </p>
                </div>
                <Switch
                  id="customize-toggle"
                  checked={customize}
                  onCheckedChange={setCustomize}
                />
              </div>
            </section>
          </div>

          {/* Right column — Preview */}
          <div className="md:overflow-y-auto bg-muted/20">
            <div className="sticky top-0 px-5 py-3 bg-muted/40 backdrop-blur border-b border-border z-10">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Preview {customize && <span className="text-primary normal-case font-medium ml-1">· editing</span>}
                </div>
                {customize && (Object.keys(overrides).length > 0 || additional.length > 0) && (
                  <button
                    type="button"
                    onClick={resetCustomizations}
                    className="text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                  >
                    Reset to template defaults
                  </button>
                )}
              </div>
              <div className="text-sm font-medium">
                {previewLoading || !preview ? (
                  <span className="text-muted-foreground">Loading preview…</span>
                ) : (
                  <>
                    {effectiveCount} task
                    {effectiveCount === 1 ? "" : "s"}
                    {!customize && preview.checklistItemsTotal > 0 && (
                      <> · {preview.checklistItemsTotal} checklist item
                        {preview.checklistItemsTotal === 1 ? "" : "s"}</>
                    )}{" "}
                    across{" "}
                    {effectiveSubProjectCount || "no"} sub-project
                    {effectiveSubProjectCount === 1 ? "" : "s"} will be created on{" "}
                    <span className="text-primary">{format(anchorDate, "PPP")}</span>.
                  </>
                )}
              </div>
            </div>

            <div className="p-5">
              {previewLoading && !preview ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : preview ? (
                customize ? (
                  <EditablePreview
                    preview={preview}
                    anchorDate={anchorDate}
                    overrides={overrides}
                    additional={additional}
                    onOverride={setOverride}
                    onAddTask={(label) =>
                      setAdditional((arr) => [
                        ...arr,
                        { title: "New task", sub_project_label: label, due_offset_days: 0 },
                      ])
                    }
                    onUpdateAdditional={(idx, patch) =>
                      setAdditional((arr) =>
                        arr.map((a, i) => (i === idx ? { ...a, ...patch } : a)),
                      )
                    }
                    onRemoveAdditional={(idx) =>
                      setAdditional((arr) => arr.filter((_, i) => i !== idx))
                    }
                  />
                ) : (
                  <PreviewTaskGroups preview={preview} />
                )
              ) : (
                <div className="text-xs text-muted-foreground text-center py-12">
                  Pick a target to see the preview.
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {!appliedResult && (
        <DialogFooter className="px-4 sm:px-6 py-3 sm:py-4 border-t bg-background gap-2 flex-col sm:flex-row" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}>
          <Button variant="ghost" onClick={onClose} disabled={applying}>
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => handleApply({ schedule: false })}
            disabled={!canApply}
          >
            {applying && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Apply once
          </Button>
          <Button
            onClick={() => handleApply({ schedule: true })}
            disabled={!canApply || !canSchedule || !scheduleOpen}
            title={
              !scheduleOpen
                ? "Open the schedule section to enable"
                : !canApply
                ? mode === "new"
                  ? "Enter a client name"
                  : "Pick a client"
                : !canSchedule
                ? "Pick a frequency and a valid anchor day"
                : undefined
            }
          >
            {applying && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Apply and schedule
          </Button>
        </DialogFooter>
        )}

      </DialogContent>
    </Dialog>
  );
}

function PreviewTaskGroups({ preview }: { preview: ApplicationPreview }) {
  // Group tasks by sub_project_label (null = "Ungrouped")
  const groups = preview.tasks.reduce<Record<string, typeof preview.tasks>>(
    (acc, t) => {
      const key = t.sub_project_label ?? "Ungrouped";
      (acc[key] ||= []).push(t);
      return acc;
    },
    {},
  );

  const groupNames = Object.keys(groups);
  if (groupNames.length === 0) {
    return (
      <div className="text-xs text-muted-foreground text-center py-8">
        This template has no tasks.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {groupNames.map((label) => (
        <div key={label}>
          <div className="flex items-center gap-2 mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {label}
            </h4>
            <Badge variant="secondary" className="text-[10px] h-4">
              {groups[label].length}
            </Badge>
          </div>
          <div className="space-y-1.5">
            {groups[label].map((t, i) => (
              <PreviewTaskRow key={`${label}-${i}`} task={t} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function PreviewTaskRow({ task }: { task: ApplicationPreview["tasks"][number] }) {
  const date = new Date(task.scheduled_date + "T00:00:00");
  const dow = date.getDay();
  const isWeekend = dow === 0 || dow === 6;
  const weekendHint = dow === 6 ? "Sat" : dow === 0 ? "Sun" : null;

  return (
    <div className="flex items-center gap-3 p-2 rounded-md border border-border bg-card">
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium truncate">{task.title}</div>
      </div>
      <span
        className={cn(
          "text-[10px] font-medium px-1.5 py-0.5 rounded-full",
          PRIORITY_PILL[task.priority],
        )}
      >
        {task.priority}
      </span>
      <span
        className={cn(
          "text-[10px] tabular-nums w-24 text-right",
          isWeekend ? "text-amber-600" : "text-muted-foreground",
        )}
      >
        Due {format(date, "MMM d")}
        {weekendHint && (
          <span className="ml-1 text-amber-600">({weekendHint})</span>
        )}
      </span>
      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground w-20 text-center">
        {STATUS_LABEL[task.default_status]}
      </span>
    </div>
  );
}

/* ------------------- Editable preview (customize mode) ------------------- */

interface EditablePreviewProps {
  preview: ApplicationPreview;
  anchorDate: Date;
  overrides: Record<string, TaskCustomization>;
  additional: AdditionalTask[];
  onOverride: (taskId: string, patch: TaskCustomization) => void;
  onAddTask: (subProjectLabel: string | null) => void;
  onUpdateAdditional: (idx: number, patch: Partial<AdditionalTask>) => void;
  onRemoveAdditional: (idx: number) => void;
}

function EditablePreview({
  preview,
  anchorDate,
  overrides,
  additional,
  onOverride,
  onAddTask,
  onUpdateAdditional,
  onRemoveAdditional,
}: EditablePreviewProps) {
  // Build grouping keyed by effective sub_project_label (apply overrides).
  type Row =
    | { kind: "template"; task: ApplicationPreview["tasks"][number] }
    | { kind: "additional"; index: number; task: AdditionalTask };

  const allRows: Row[] = [
    ...preview.tasks.map((t) => ({ kind: "template" as const, task: t })),
    ...additional.map((a, i) => ({ kind: "additional" as const, index: i, task: a })),
  ];

  const labelOf = (r: Row): string => {
    if (r.kind === "template") {
      const o = overrides[r.task.id];
      const lbl = o?.sub_project_label !== undefined ? o.sub_project_label : r.task.sub_project_label;
      return lbl ?? "Ungrouped";
    }
    return r.task.sub_project_label ?? "Ungrouped";
  };

  const groups: Record<string, Row[]> = {};
  allRows.forEach((r) => {
    const key = labelOf(r);
    (groups[key] ||= []).push(r);
  });
  // Ensure all distinct template labels show even if empty after exclusion
  preview.tasks.forEach((t) => {
    const lbl = t.sub_project_label ?? "Ungrouped";
    if (!groups[lbl]) groups[lbl] = [];
  });

  const groupNames = Object.keys(groups);

  return (
    <div className="space-y-5">
      {groupNames.map((label) => (
        <div key={label}>
          <div className="flex items-center gap-2 mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {label}
            </h4>
            <Badge variant="secondary" className="text-[10px] h-4">
              {groups[label].filter((r) =>
                r.kind === "template" ? overrides[r.task.id]?.include !== false : true,
              ).length}
            </Badge>
          </div>
          <div className="space-y-1.5">
            {groups[label].map((r, i) =>
              r.kind === "template" ? (
                <EditableTaskRow
                  key={`t-${r.task.id}`}
                  task={r.task}
                  override={overrides[r.task.id]}
                  anchorDate={anchorDate}
                  onChange={(patch) => onOverride(r.task.id, patch)}
                />
              ) : (
                <AdditionalTaskRow
                  key={`a-${r.index}`}
                  task={r.task}
                  anchorDate={anchorDate}
                  onChange={(patch) => onUpdateAdditional(r.index, patch)}
                  onRemove={() => onRemoveAdditional(r.index)}
                />
              ),
            )}
            <button
              type="button"
              onClick={() => onAddTask(label === "Ungrouped" ? null : label)}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors px-2 py-1"
            >
              <Plus className="h-3 w-3" /> Add task
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function EditableTaskRow({
  task,
  override,
  anchorDate,
  onChange,
}: {
  task: ApplicationPreview["tasks"][number];
  override: TaskCustomization | undefined;
  anchorDate: Date;
  onChange: (patch: TaskCustomization) => void;
}) {
  const included = override?.include !== false;
  const title = override?.title ?? task.title;
  const description = override?.description !== undefined ? override.description : task.description;
  const offset = override?.due_offset_days ?? task.due_offset_days;
  const dateStr = offsetDate(anchorDate, offset);
  const date = new Date(dateStr + "T00:00:00");
  const [descOpen, setDescOpen] = useState<boolean>(!!description);

  return (
    <div
      className={cn(
        "group rounded-md border border-border bg-card",
        !included && "opacity-50",
      )}
    >
      <div className="flex items-center gap-2 p-2">
        <Checkbox
          checked={included}
          onCheckedChange={(v) => onChange({ include: v !== false })}
        />
        <Input
          value={title}
          onChange={(e) => onChange({ title: e.target.value })}
          disabled={!included}
          className="h-7 text-xs flex-1"
        />
        <Input
          type="number"
          value={offset}
          onChange={(e) => onChange({ due_offset_days: Number(e.target.value) || 0 })}
          disabled={!included}
          className="h-7 text-xs w-16 tabular-nums"
          title={`Due ${format(date, "MMM d")}`}
        />
        <span className="text-[10px] tabular-nums text-muted-foreground w-16 text-right">
          {format(date, "MMM d")}
        </span>
        <button
          type="button"
          onClick={() => setDescOpen((o) => !o)}
          disabled={!included}
          className={cn(
            "text-[10px] px-1.5 py-0.5 rounded border border-border transition-colors",
            description ? "text-foreground bg-muted" : "text-muted-foreground hover:text-foreground",
          )}
          title={description ? "Edit description" : "Add description"}
        >
          {descOpen ? "−" : "＋"} desc
        </button>
        <button
          type="button"
          onClick={() => onChange({ include: false })}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
          aria-label="Remove task"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {descOpen && (
        <div className="px-2 pb-2">
          <Textarea
            value={description ?? ""}
            onChange={(e) => onChange({ description: e.target.value || null })}
            disabled={!included}
            rows={3}
            placeholder="Description (optional)"
            className="text-xs min-h-[64px]"
          />
        </div>
      )}
    </div>
  );
}

function AdditionalTaskRow({
  task,
  anchorDate,
  onChange,
  onRemove,
}: {
  task: AdditionalTask;
  anchorDate: Date;
  onChange: (patch: Partial<AdditionalTask>) => void;
  onRemove: () => void;
}) {
  const offset = task.due_offset_days ?? 0;
  const dateStr = offsetDate(anchorDate, offset);
  const date = new Date(dateStr + "T00:00:00");
  const [descOpen, setDescOpen] = useState<boolean>(!!task.description);
  return (
    <div className="group rounded-md border border-dashed border-primary/40 bg-primary/5">
      <div className="flex items-center gap-2 p-2">
        <Plus className="h-3 w-3 text-primary shrink-0" />
        <Input
          value={task.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="h-7 text-xs flex-1"
          placeholder="Task title"
        />
        <Input
          type="number"
          value={offset}
          onChange={(e) => onChange({ due_offset_days: Number(e.target.value) || 0 })}
          className="h-7 text-xs w-16 tabular-nums"
        />
        <span className="text-[10px] tabular-nums text-muted-foreground w-16 text-right">
          {format(date, "MMM d")}
        </span>
        <button
          type="button"
          onClick={() => setDescOpen((o) => !o)}
          className={cn(
            "text-[10px] px-1.5 py-0.5 rounded border border-border transition-colors",
            task.description ? "text-foreground bg-muted" : "text-muted-foreground hover:text-foreground",
          )}
          title={task.description ? "Edit description" : "Add description"}
        >
          {descOpen ? "−" : "＋"} desc
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="text-muted-foreground hover:text-destructive"
          aria-label="Remove task"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {descOpen && (
        <div className="px-2 pb-2">
          <Textarea
            value={task.description ?? ""}
            onChange={(e) => onChange({ description: e.target.value || null })}
            rows={3}
            placeholder="Description (optional)"
            className="text-xs min-h-[64px]"
          />
        </div>
      )}
    </div>
  );
}

function PostApplyConfirmation({
  applied,
  templateName,
  confirmUndo,
  undoing,
  onKeep,
  onUndo,
  onCancelConfirm,
}: {
  applied: AppliedSummary;
  templateName: string;
  confirmUndo: boolean;
  undoing: boolean;
  onKeep: () => void;
  onUndo: () => void;
  onCancelConfirm: () => void;
}) {
  const taskCount = applied.createdTaskIds.length;
  const subCount = applied.createdSubProjectIds.length;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-y-auto px-6 py-10 flex flex-col items-center text-center gap-5">
        <div className="h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h3 className="text-lg font-semibold">Template applied</h3>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{templateName}</span> created{" "}
            <span className="font-medium text-foreground">
              {taskCount} task{taskCount === 1 ? "" : "s"}
            </span>
            {subCount > 0 && (
              <>
                {" "}and{" "}
                <span className="font-medium text-foreground">
                  {subCount} new sub-project{subCount === 1 ? "" : "s"}
                </span>
              </>
            )}{" "}
            in{" "}
            <span className="font-medium text-foreground">
              {applied.clientName || "the selected client"}
            </span>
            {applied.clientCreated && (
              <Badge variant="outline" className="ml-2 align-middle text-[10px] uppercase tracking-wide">
                New client
              </Badge>
            )}
            .
          </p>
          <p className="text-xs text-muted-foreground pt-1">
            Made a mistake? You can undo the whole application — nothing will be kept.
          </p>
        </div>
      </div>

      <DialogFooter
        className="px-4 sm:px-6 py-3 sm:py-4 border-t bg-background gap-2 flex-col sm:flex-row"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      >
        {confirmUndo ? (
          <>
            <Button
              variant="ghost"
              onClick={onCancelConfirm}
              disabled={undoing}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={onUndo}
              disabled={undoing}
            >
              {undoing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Undo2 className="h-4 w-4 mr-2" />
              )}
              Click again to confirm undo
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={onUndo}
              disabled={undoing}
              className="text-destructive hover:text-destructive"
            >
              <Undo2 className="h-4 w-4 mr-2" />
              Undo application
            </Button>
            <Button onClick={onKeep} disabled={undoing}>
              Keep & open client
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
}

