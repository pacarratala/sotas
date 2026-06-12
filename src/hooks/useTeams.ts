import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type TeamRole = "owner" | "admin" | "member" | "viewer";

/** Roles allowed to invite, remove or change other members. */
export function canManageMembers(role: TeamRole | undefined | null): boolean {
  return role === "owner" || role === "admin";
}

/** Roles allowed to create/edit team-scoped tasks, projects and notes. */
export function canWriteTeam(role: TeamRole | undefined | null): boolean {
  return role === "owner" || role === "admin" || role === "member";
}

/** Human label + Tailwind chip classes for a role. */
export const ROLE_META: Record<TeamRole, { label: string; chip: string }> = {
  owner:  { label: "Owner",  chip: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  admin:  { label: "Admin",  chip: "bg-primary/15 text-primary" },
  member: { label: "Member", chip: "bg-muted text-muted-foreground" },
  viewer: { label: "Viewer", chip: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
};

export interface Team {
  id: string;
  name: string;
  color: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: TeamRole;
  joined_at: string;
  // joined from profiles
  display_name?: string | null;
  avatar_url?: string | null;
}

export interface TeamInvitation {
  id: string;
  team_id: string;
  email: string | null;
  token: string;
  role: TeamRole;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  created_at: string;
}

export const TEAMS_KEY = "teams";
export const TEAM_MEMBERS_KEY = "team_members";
export const TEAM_INVITATIONS_KEY = "team_invitations";

export function useTeams(userId: string | null) {
  const qc = useQueryClient();

  const { data: teams = [], isLoading } = useQuery({
    queryKey: [TEAMS_KEY, userId],
    enabled: !!userId,
    staleTime: 30_000,
    queryFn: async (): Promise<Team[]> => {
      const { data, error } = await supabase
        .from("teams")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Team[];
    },
  });

  // realtime invalidate
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`teams-rq-${userId}-${Math.random().toString(36).slice(2, 10)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, () =>
        qc.invalidateQueries({ queryKey: [TEAMS_KEY, userId] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "team_members" }, () => {
        qc.invalidateQueries({ queryKey: [TEAMS_KEY, userId] });
        qc.invalidateQueries({ queryKey: [TEAM_MEMBERS_KEY] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "team_invitations" }, () =>
        qc.invalidateQueries({ queryKey: [TEAM_INVITATIONS_KEY] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, qc]);

  // ── create ──
  const createMutation = useMutation({
    mutationFn: async (input: { name: string; color?: string }) => {
      if (!userId) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("teams")
        .insert({ name: input.name.trim().slice(0, 80), color: input.color ?? "#5A8CB9", owner_id: userId })
        .select()
        .single();
      if (error) throw error;
      return data as Team;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAMS_KEY, userId] }),
  });

  // ── rename / recolor ──
  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Pick<Team, "name" | "color">> }) => {
      const { error } = await supabase.from("teams").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAMS_KEY, userId] }),
  });

  // ── delete ──
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("teams").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAMS_KEY, userId] }),
  });

  return {
    teams,
    loading: isLoading,
    createTeam: (name: string, color?: string) => createMutation.mutateAsync({ name, color }),
    renameTeam: (id: string, name: string) => updateMutation.mutateAsync({ id, patch: { name } }),
    recolorTeam: (id: string, color: string) => updateMutation.mutateAsync({ id, patch: { color } }),
    deleteTeam: (id: string) => deleteMutation.mutateAsync(id),
  };
}

export function useTeamMembers(teamId: string | null) {
  const qc = useQueryClient();

  const { data: members = [], isLoading } = useQuery({
    queryKey: [TEAM_MEMBERS_KEY, teamId],
    enabled: !!teamId,
    queryFn: async (): Promise<TeamMember[]> => {
      const { data, error } = await supabase
        .from("team_members")
        .select("*")
        .eq("team_id", teamId!)
        .order("joined_at");
      if (error) throw error;
      const rows = (data ?? []) as TeamMember[];
      if (rows.length === 0) return rows;
      // hydrate profiles
      const ids = Array.from(new Set(rows.map((r) => r.user_id)));
      const { data: profs } = await (supabase as any).rpc("get_teammate_profiles", { _ids: ids });
      const byId = new Map(((profs ?? []) as any[]).map((p: any) => [p.id, p]));
      return rows.map((r) => {
        const p = byId.get(r.user_id);
        return { ...r, display_name: p?.display_name ?? null, avatar_url: p?.avatar_url ?? null };
      });
    },
  });

  const setRole = useMutation({
    mutationFn: async ({ memberId, role }: { memberId: string; role: TeamRole }) => {
      const { error } = await supabase.from("team_members").update({ role }).eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAM_MEMBERS_KEY, teamId] }),
  });

  const removeMember = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from("team_members").delete().eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAM_MEMBERS_KEY, teamId] }),
  });

  return {
    members,
    loading: isLoading,
    setRole: (memberId: string, role: TeamRole) => setRole.mutateAsync({ memberId, role }),
    removeMember: (memberId: string) => removeMember.mutateAsync(memberId),
  };
}

export function useTeamInvitations(teamId: string | null, userId: string | null) {
  const qc = useQueryClient();

  const { data: invitations = [] } = useQuery({
    queryKey: [TEAM_INVITATIONS_KEY, teamId],
    enabled: !!teamId,
    queryFn: async (): Promise<TeamInvitation[]> => {
      const { data, error } = await supabase
        .from("team_invitations")
        .select("*")
        .eq("team_id", teamId!)
        .is("accepted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as TeamInvitation[];
    },
  });

  const create = useMutation({
    mutationFn: async (input: { email?: string | null; role?: TeamRole }) => {
      if (!teamId || !userId) throw new Error("Missing context");
      const { data, error } = await supabase
        .from("team_invitations")
        .insert({
          team_id: teamId,
          email: input.email?.trim() || null,
          role: input.role ?? "member",
          invited_by: userId,
        })
        .select()
        .single();
      if (error) throw error;
      return data as TeamInvitation;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAM_INVITATIONS_KEY, teamId] }),
  });

  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("team_invitations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [TEAM_INVITATIONS_KEY, teamId] }),
  });

  return {
    invitations,
    createInvitation: (email?: string | null, role: TeamRole = "member") =>
      create.mutateAsync({ email, role }),
    revokeInvitation: (id: string) => revoke.mutateAsync(id),
  };
}

/** Public-facing: read minimal invitation+team info by token via SECURITY DEFINER RPC.
 *  Never exposes email or token to the client. */
export async function fetchInvitationByToken(token: string): Promise<{
  invitation: TeamInvitation | null;
  team: Team | null;
}> {
  const { data, error } = await (supabase.rpc as any)("get_invitation_by_token", { _token: token });
  if (error || !data || !Array.isArray(data) || data.length === 0) {
    return { invitation: null, team: null };
  }
  const row = data[0] as {
    invitation_id: string;
    team_id: string;
    team_name: string;
    team_color: string;
    role: TeamRole;
    expires_at: string;
    accepted_at: string | null;
  };
  const invitation: TeamInvitation = {
    id: row.invitation_id,
    team_id: row.team_id,
    email: null,
    token: "", // never returned by the RPC
    role: row.role,
    invited_by: "",
    accepted_at: row.accepted_at,
    accepted_by: null,
    expires_at: row.expires_at,
    created_at: "",
  } as unknown as TeamInvitation;
  const team: Team = {
    id: row.team_id,
    name: row.team_name,
    color: row.team_color,
  } as unknown as Team;
  return { invitation, team };
}

/** Accept an invitation atomically via SECURITY DEFINER RPC.
 *  Server validates token, expiry, accepted state, creates membership,
 *  and marks the invitation accepted in a single transaction. */
export async function acceptInvitation(token: string, _userId: string): Promise<{ teamId: string } | null> {
  const { data, error } = await (supabase.rpc as any)("accept_team_invitation", { _token: token });
  if (error) throw new Error(error.message ?? "Could not accept invitation");
  if (!data) return null;
  return { teamId: data as string };
}

