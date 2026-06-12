import { useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useCaptures, type CaptureKind } from "@/hooks/useCaptures";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { SaveTarget } from "@/components/app/quick-capture/CaptureActions";

export interface DispatchInput {
  kind: CaptureKind;
  title?: string | null;
  body?: string | null;
  url?: string | null;
  link_meta?: Record<string, unknown> | null;
  file_path?: string | null;
  duration_seconds?: number | null;
  transcript?: string | null;
}

/** Dispatches a Quick Capture payload to either inbox/task/note destination. */
export function useCaptureDispatch() {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const { create: createCapture } = useCaptures(user?.id ?? null);
  const { createTask } = useTasks(user?.id ?? null);
  const { createNote } = useNotes(user?.id ?? null);
  const { toast } = useToast();

  return useCallback(
    async (input: DispatchInput, opts: { target: SaveTarget; projectId: string | null }) => {
      const ws = workspace !== "all" ? workspace : "personal";
      const fallbackTitle =
        input.title?.trim() ||
        (input.body ? input.body.trim().slice(0, 80) : null) ||
        input.url ||
        (input.kind === "voice" ? "Voice capture" : "Capture");

      if (opts.target === "inbox") {
        await createCapture({
          kind: input.kind,
          title: input.title ?? null,
          body: input.body ?? null,
          url: input.url ?? null,
          link_meta: input.link_meta ?? null,
          file_path: input.file_path ?? null,
          duration_seconds: input.duration_seconds ?? null,
          transcript: input.transcript ?? null,
          workspace: ws,
        });
        toast({ title: "Saved to Inbox" });
        return;
      }

      // Always also persist the capture for traceability/storage references.
      // For task/note we mark it triaged immediately.
      const capture = await createCapture({
        kind: input.kind,
        title: input.title ?? null,
        body: input.body ?? null,
        url: input.url ?? null,
        link_meta: input.link_meta ?? null,
        file_path: input.file_path ?? null,
        duration_seconds: input.duration_seconds ?? null,
        transcript: input.transcript ?? null,
        workspace: ws,
        status: "triaged",
        triaged_at: new Date().toISOString(),
      });

      if (opts.target === "task") {
        const desc = [input.body, input.transcript, input.url]
          .filter(Boolean)
          .join("\n\n");
        const taskId = await createTask({
          title: fallbackTitle as string,
          bucket: "inbox",
          project_id: opts.projectId ?? undefined,
          workspace: ws,
        });
        if (taskId && desc) {
          await supabase.from("tasks").update({ description: desc }).eq("id", taskId);
        }
        toast({ title: "Saved as task" });
      } else if (opts.target === "note") {
        const md = [
          input.body,
          input.url ? `\n[${input.title ?? input.url}](${input.url})` : null,
          input.transcript ? `\n> ${input.transcript}` : null,
        ].filter(Boolean).join("\n\n");
        await createNote(fallbackTitle as string, md || "", ws);
        toast({ title: "Saved as note" });
      }
      return capture;
    },
    [user, workspace, createCapture, createTask, createNote, toast]
  );
}
