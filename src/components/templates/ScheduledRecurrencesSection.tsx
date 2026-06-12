import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar as CalendarIcon, Pause, Play, Trash2, LayoutTemplate } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import {
  listSchedules,
  setScheduleActive,
  deleteSchedule,
  describeSchedule,
  formatScheduleDate,
  type TemplateSchedule,
} from "@/lib/template-schedules";

interface ProjectMini { id: string; name: string; color: string }
interface TemplateMini { id: string; name: string; color: string }

export function ScheduledRecurrencesSection() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ["template-schedules", user?.id],
    enabled: !!user,
    queryFn: () => listSchedules(user!.id),
  });

  const templateIds = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.template_id))),
    [schedules],
  );
  const clientIds = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.target_client_id))),
    [schedules],
  );

  const { data: templates = [] } = useQuery({
    queryKey: ["templates-mini", templateIds.sort().join(",")],
    enabled: templateIds.length > 0,
    queryFn: async (): Promise<TemplateMini[]> => {
      const { data, error } = await supabase
        .from("templates")
        .select("id, name, color")
        .in("id", templateIds);
      if (error) throw error;
      return (data ?? []) as TemplateMini[];
    },
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-mini", clientIds.sort().join(",")],
    enabled: clientIds.length > 0,
    queryFn: async (): Promise<ProjectMini[]> => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, name, color")
        .in("id", clientIds);
      if (error) throw error;
      return (data ?? []) as ProjectMini[];
    },
  });

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const cliMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const handleToggle = async (s: TemplateSchedule, next: boolean) => {
    try {
      await setScheduleActive(s.id, next);
      toast.success(next ? "Schedule resumed" : "Schedule paused");
      qc.invalidateQueries({ queryKey: ["template-schedules"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to update");
    }
  };

  const handleDelete = async (s: TemplateSchedule) => {
    if (!window.confirm("Delete this schedule? Existing tasks won't be removed.")) return;
    try {
      await deleteSchedule(s.id);
      toast.success("Schedule deleted");
      qc.invalidateQueries({ queryKey: ["template-schedules"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to delete");
    }
  };

  if (isLoading) {
    return (
      <div className="text-xs text-muted-foreground py-8 text-center">
        Loading schedules…
      </div>
    );
  }

  if (schedules.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card/40 py-10 px-4 text-center">
        <CalendarIcon className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
        <div className="text-sm font-medium mb-1">No scheduled recurrences</div>
        <div className="text-xs text-muted-foreground">
          When applying a template to an existing client, expand “Schedule this template to
          recur” to set it up.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {schedules.map((s) => {
        const tpl = tplMap.get(s.template_id);
        const cli = cliMap.get(s.target_client_id);
        return (
          <div
            key={s.id}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg border bg-card",
              s.is_active ? "border-border" : "border-border opacity-60",
            )}
          >
            <div className="h-8 w-8 rounded-md bg-muted flex items-center justify-center shrink-0">
              <LayoutTemplate className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">
                {tpl?.name ?? "Template (deleted)"}
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                {cli && (
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cli.color }}
                    />
                    {cli.name}
                  </span>
                )}
                <span>·</span>
                <span>{describeSchedule(s)}</span>
              </div>
            </div>
            <div className="text-right text-xs shrink-0">
              <div className="text-muted-foreground">Next run</div>
              <div className="font-medium tabular-nums">
                {formatScheduleDate(s.next_run_at)}
              </div>
            </div>
            <Switch
              checked={s.is_active}
              onCheckedChange={(v) => handleToggle(s, v)}
              aria-label={s.is_active ? "Pause schedule" : "Resume schedule"}
            />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => handleDelete(s)}
              aria-label="Delete schedule"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
