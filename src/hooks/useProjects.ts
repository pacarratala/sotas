import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/hooks/useWorkspace";

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string | null;
  position: number;
  parent_id: string | null;
  archived: boolean;
  workspace: string;
  team_id: string | null;
  prefix?: string | null;
  created_at: string;
  updated_at: string;
}

export const PROJECT_COLORS = [
  "#C4B5FD", "#F9A8D4", "#FCA5A5", "#FDBA74", "#86EFAC",
  "#A5F3FC", "#93C5FD", "#DDD6FE", "#CBD5E1",
];

const PROJECTS_KEY = "projects";

async function fetchProjects(userId: string): Promise<Project[]> {
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("archived", false)
    .order("position", { ascending: true });
  if (error) throw error;
  return (data as Project[]).map((p) => ({
    ...p,
    workspace: (p.workspace || "personal").toLowerCase(),
  }));
}

export function useProjects(userId: string | null) {
  const qc = useQueryClient();
  const { activeTeamId, workspace: activeWorkspace } = useWorkspace();

  const queryKey = [PROJECTS_KEY, userId] as const;

  const { data: allProjects = [], isLoading: loading } = useQuery({
    queryKey,
    queryFn: () => fetchProjects(userId!),
    enabled: !!userId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  // Filter by active workspace (personal/team = team_id match; custom ws = workspace string match)
  const projects = useMemo(
    () => {
      const isCustom = typeof activeWorkspace === "string" && activeWorkspace.startsWith("ws_");
      return allProjects.filter((p) => {
        const teamMatch = activeTeamId === null ? !p.team_id : p.team_id === activeTeamId;
        if (!teamMatch) return false;
        if (isCustom) return p.workspace === activeWorkspace;
        return true;
      });
    },
    [allProjects, activeTeamId, activeWorkspace],
  );

  // Supabase realtime → invalidate the query (deduplicated by React Query)
  useEffect(() => {
    if (!userId) return;
    const channelName = `projects-rq-${userId}-${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "projects", filter: `user_id=eq.${userId}` },
        () => {
          qc.invalidateQueries({ queryKey: [PROJECTS_KEY, userId] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  // ─── Mutations ───

  const createMutation = useMutation({
    mutationFn: async (input: {
      name: string;
      color: string;
      kind: "project" | "folder";
      parentId: string | null;
      workspace: string;
    }) => {
      if (!userId) throw new Error("Not authenticated");
      const trimmedName = input.name.trim().slice(0, 100);
      if (!trimmedName) throw new Error("Name cannot be empty");
      const maxPos = Math.max(0, ...projects.map((p) => p.position));
      const { data, error } = await supabase
        .from("projects")
        .insert({
          user_id: userId,
          name: trimmedName,
          color: input.color,
          icon: input.kind,
          position: maxPos + 1,
          parent_id: input.kind === "folder" ? input.parentId : null,
          workspace: input.workspace.toLowerCase(),
          team_id: activeTeamId,
        })
        .select()
        .single();
      if (error) throw error;
      return data as Project;
    },
    onSuccess: (newProject) => {
      // Optimistically add to cache immediately
      qc.setQueryData<Project[]>(queryKey, (old = []) => {
        if (old.some((p) => p.id === newProject.id)) return old;
        return [...old, newProject].sort((a, b) => a.position - b.position);
      });
    },
  });

  const createProject = useCallback(
    async (
      name: string,
      color = "#7C3AED",
      kind: "project" | "folder" = "project",
      parentId: string | null = null,
      workspace: string = "personal"
    ) => {
      try {
        const data = await createMutation.mutateAsync({ name, color, kind, parentId, workspace });
        return { data };
      } catch (error) {
        console.error("createProject error:", error);
        return { error };
      }
    },
    [createMutation]
  );

  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Project> }) => {
      const normalizedPatch = patch.workspace
        ? { ...patch, workspace: patch.workspace.toLowerCase() }
        : patch;
      const { error } = await supabase.from("projects").update(normalizedPatch).eq("id", id);
      if (error) throw error;
      return { id, patch: normalizedPatch };
    },
    onMutate: async ({ id, patch }) => {
      const normalizedPatch = patch.workspace
        ? { ...patch, workspace: patch.workspace.toLowerCase() }
        : patch;
      // Cancel in-flight queries to prevent them overwriting our optimistic update
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<Project[]>(queryKey);
      qc.setQueryData<Project[]>(queryKey, (old = []) =>
        old.map((p) => (p.id === id ? { ...p, ...normalizedPatch } as Project : p))
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      // Rollback on error
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
    },
    onSettled: () => {
      // Refetch once settled to ensure server truth
      qc.invalidateQueries({ queryKey });
    },
  });

  const updateProject = useCallback(
    async (id: string, patch: Partial<Project>) => {
      try {
        await updateMutation.mutateAsync({ id, patch });
      } catch (error) {
        console.error("updateProject error:", error);
      }
    },
    [updateMutation]
  );

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<Project[]>(queryKey);
      qc.setQueryData<Project[]>(queryKey, (old = []) => old.filter((p) => p.id !== id));
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const deleteProject = useCallback(
    async (id: string) => {
      try {
        await deleteMutation.mutateAsync(id);
      } catch (error) {
        console.error("deleteProject error:", error);
      }
    },
    [deleteMutation]
  );

  const archiveProject = useCallback(
    async (id: string) => {
      try {
        // Archive the project/folder itself
        await updateMutation.mutateAsync({ id, patch: { archived: true } });
        // If it's a project, also archive all child folders
        const children = projects.filter((p) => p.parent_id === id);
        for (const child of children) {
          await updateMutation.mutateAsync({ id: child.id, patch: { archived: true } });
        }
      } catch (error) {
        console.error("archiveProject error:", error);
      }
    },
    [updateMutation, projects]
  );

  return { projects, loading, createProject, updateProject, deleteProject, archiveProject };
}
