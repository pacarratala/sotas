import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Users, Trash2, Copy, Check, Crown, Mail, Link2, ArrowLeft, X, Activity, CheckCircle2, Sparkles, Settings as SettingsIcon, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  useTeams,
  useTeamMembers,
  useTeamInvitations,
  canManageMembers,
  ROLE_META,
  type Team,
  type TeamRole,
} from "@/hooks/useTeams";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useWorkspace } from "@/hooks/useWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { TeamDashboard } from "@/components/app/TeamDashboard";

function colorFromName(name: string, fallback?: string): string {
  if (fallback) return fallback;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 55%, 55%)`;
}

export default function TeamsPage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { teams, createTeam, deleteTeam, loading } = useTeams(userId);
  const { setActive } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("team");
  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedId) ?? null,
    [teams, selectedId],
  );

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    if (params.get("create") === "1") {
      setCreating(true);
      const next = new URLSearchParams(params);
      next.delete("create");
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n) return;
    try {
      const t = await createTeam(n);
      toast.success(`Team "${t.name}" created — invite teammates next!`);
      setNewName("");
      setCreating(false);
      setActive(t.id);
      setParams({ team: t.id });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create team");
    }
  };

  // ── EMPTY STATE — educational landing ──
  if (!loading && teams.length === 0 && !selectedTeam) {
    return (
      <>
        <div className="mx-auto max-w-5xl px-6 py-16 space-y-12">
          <header className="text-center space-y-4 max-w-2xl mx-auto">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">Work better together</h1>
            <p className="text-base sm:text-lg text-muted-foreground">
              Bring your team into Sotas. Share projects, assign tasks, and stay aligned without endless meetings.
            </p>
          </header>

          <div className="grid sm:grid-cols-3 gap-8 max-w-4xl mx-auto">
            <Benefit
              icon={<Users className="h-12 w-12 text-primary" strokeWidth={1.5} />}
              title="Shared projects"
              body={`Everyone sees the same source of truth. No more "did you see my email?" moments.`}
            />
            <Benefit
              icon={<CheckCircle2 className="h-12 w-12 text-primary" strokeWidth={1.5} />}
              title="Assign and track"
              body="Assign tasks, set deadlines, leave comments. Watch progress happen in real time."
            />
            <Benefit
              icon={<Activity className="h-12 w-12 text-primary" strokeWidth={1.5} />}
              title="Activity feed"
              body="Know exactly who did what and when. Onboard newcomers in seconds."
            />
          </div>

          {/* Visual placeholder */}
          <div className="max-w-3xl mx-auto">
            <div className="aspect-[16/9] rounded-2xl border bg-gradient-to-br from-muted/40 to-muted/10 flex items-center justify-center text-sm text-muted-foreground shadow-sm">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" /> Demo screenshot coming soon
              </span>
            </div>
          </div>

          {/* CTA */}
          <div className="text-center space-y-2">
            <Button
              size="lg"
              className="btn-sotas px-8 py-6 text-base"
              onClick={() => setCreating(true)}
            >
              <Plus className="h-5 w-5 mr-1.5" /> Create your first team
            </Button>
            <p className="text-xs text-muted-foreground">
              Free during beta. Team plan launching soon — no credit card required.
            </p>
          </div>
        </div>

        <CreateTeamDialog
          open={creating}
          onOpenChange={setCreating}
          name={newName}
          setName={setNewName}
          onSubmit={handleCreate}
        />
      </>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        {!selectedTeam ? (
          <>
            <div>
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold">Your teams</h1>
                <Button
                  onClick={() => setCreating(true)}
                  size="sm"
                  className="btn-sotas shrink-0 h-9"
                >
                  <Plus className="h-4 w-4 mr-1.5" /> New team
                </Button>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Switch into a team workspace from the sidebar to see its tasks, projects and notes.
              </p>
            </div>

            {loading ? (
              <p className="text-muted-foreground text-sm">Loading…</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {teams.map((t) => (
                  <TeamCard
                    key={t.id}
                    team={t}
                    onOpen={() => setParams({ team: t.id })}
                    onSwitch={() => {
                      setActive(t.id);
                      toast.success(`Switched to ${t.name}`);
                    }}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <TeamDetail
            team={selectedTeam}
            onBack={() => setParams({})}
            onDelete={async () => {
              await deleteTeam(selectedTeam.id);
              toast.success("Team deleted");
              setParams({});
              setActive("personal");
            }}
            currentUserId={userId}
          />
        )}
      </div>

      <CreateTeamDialog
        open={creating}
        onOpenChange={setCreating}
        name={newName}
        setName={setNewName}
        onSubmit={handleCreate}
      />
    </>
  );
}

function Benefit({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="text-center space-y-3">
      <div className="flex justify-center">{icon}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
    </div>
  );
}

function CreateTeamDialog({
  open,
  onOpenChange,
  name,
  setName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  setName: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a team</DialogTitle>
          <DialogDescription>You'll be the owner. Invite members afterwards.</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="e.g. Acme Marketing"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSubmit()}
          maxLength={80}
        />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={onSubmit} className="btn-sotas" disabled={!name.trim()}>
            Create team
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TeamCard({
  team,
  onOpen,
  onSwitch,
}: {
  team: Team;
  onOpen: () => void;
  onSwitch: () => void;
}) {
  const { members } = useTeamMembers(team.id);
  const bg = colorFromName(team.name, team.color);
  const created = new Date(team.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return (
    <div className="border rounded-xl p-4 hover:bg-accent/30 transition-colors group">
      <button onClick={onOpen} className="text-left flex items-start gap-3 w-full">
        <div
          className="h-10 w-10 rounded-lg flex items-center justify-center text-white font-semibold text-base shrink-0"
          style={{ backgroundColor: bg }}
        >
          {team.name[0]?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{team.name}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {members.length} {members.length === 1 ? "member" : "members"} · Created {created}
          </div>
        </div>
      </button>
      <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-border/60">
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onSwitch}>
          Switch into
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onOpen}>
          Manage
        </Button>
      </div>
    </div>
  );
}

function TeamDetail({
  team,
  onBack,
  onDelete,
  currentUserId,
}: {
  team: Team;
  onBack: () => void;
  onDelete: () => void;
  currentUserId: string | null;
}) {
  const { members, setRole, removeMember } = useTeamMembers(team.id);
  const { invitations, createInvitation, revokeInvitation } = useTeamInvitations(
    team.id,
    currentUserId,
  );
  const { setActive } = useWorkspace();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("member");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState("dashboard");

  const myRole = members.find((m) => m.user_id === currentUserId)?.role as TeamRole | undefined;
  const isOwner = myRole === "owner";
  const canManage = canManageMembers(myRole);
  const bg = colorFromName(team.name, team.color);

  const inviteLink = (token: string) => `${window.location.origin}/join/${token}`;

  const handleCreateLink = async () => {
    try {
      const inv = await createInvitation(inviteEmail || null, inviteRole);
      const link = inviteLink(inv.token);
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success(inviteEmail ? `Invite created — link copied` : "Invite link copied to clipboard");
      setInviteEmail("");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create invitation");
    }
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div
          className="h-12 w-12 rounded-xl flex items-center justify-center text-white font-semibold text-lg shrink-0"
          style={{ backgroundColor: bg }}
        >
          {team.name[0]?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-semibold truncate">{team.name}</h1>
          <span
            className={cn(
              "inline-block text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded mt-0.5",
              ROLE_META[(myRole ?? "member") as TeamRole].chip,
            )}
          >
            {ROLE_META[(myRole ?? "member") as TeamRole].label}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setActive(team.id);
            toast.success(`Switched to ${team.name}`);
          }}
        >
          Switch into
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex min-h-[680px] w-full flex-col">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          {isOwner && <TabsTrigger value="settings">Settings</TabsTrigger>}
          {isOwner && <TabsTrigger value="billing">Billing</TabsTrigger>}
        </TabsList>

        <TabsContent value="dashboard" className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <TeamDashboard teamId={team.id} />
        </TabsContent>



        <TabsContent value="members" className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {/* Invite */}
          {canManage && (
            <section className="border rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Invite a teammate</h2>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="email"
                  placeholder="email@company.com (optional)"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="flex-1"
                />
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as TeamRole)}>
                  <SelectTrigger className="w-full sm:w-[140px] shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {isOwner && <SelectItem value="admin">Admin</SelectItem>}
                    <SelectItem value="member">Member</SelectItem>
                    <SelectItem value="viewer">Viewer (read-only)</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleCreateLink} className="btn-sotas shrink-0">
                  <Link2 className="h-4 w-4 mr-1.5" /> Create invite link
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Leave the email blank to generate a shareable link anyone can use to join.
                Viewers can see everything but can't create or edit tasks, projects or notes.
              </p>
            </section>
          )}

          {invitations.length > 0 && (
            <section className="border rounded-xl p-4 space-y-2">
              <h2 className="text-sm font-semibold">Pending invitations ({invitations.length})</h2>
              <ul className="space-y-2">
                {invitations.map((inv) => (
                  <PendingInviteRow
                    key={inv.id}
                    email={inv.email}
                    role={inv.role as TeamRole}
                    link={inviteLink(inv.token)}
                    onRevoke={canManage ? () => revokeInvitation(inv.id) : undefined}
                  />
                ))}
              </ul>
            </section>
          )}

          <section className="border rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" /> Members ({members.length})
            </h2>
            <ul className="divide-y">
              {members.map((m) => {
                const isSelf = m.user_id === currentUserId;
                const memberRole = m.role as TeamRole;
                const isMemberOwner = memberRole === "owner";
                // Owners can change anyone (except other owners); admins can change member/viewer only.
                const canEditThisRole =
                  !isMemberOwner &&
                  (isOwner || (canManage && memberRole !== "admin"));
                const canRemoveThis = !isSelf && !isMemberOwner && canManage;
                return (
                  <li key={m.id} className="py-2.5 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center text-xs font-semibold">
                      {(m.display_name?.[0] ?? "?").toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {m.display_name ?? "Unnamed"}{" "}
                        {isSelf && <span className="text-muted-foreground font-normal">(you)</span>}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1">
                        {isMemberOwner && <Crown className="h-3 w-3" />}
                        <span
                          className={cn(
                            "inline-block text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded",
                            ROLE_META[memberRole].chip,
                          )}
                        >
                          {ROLE_META[memberRole].label}
                        </span>
                      </div>
                    </div>
                    {canEditThisRole ? (
                      <Select
                        value={memberRole}
                        onValueChange={async (v) => {
                          try {
                            await setRole(m.id, v as TeamRole);
                            toast.success("Role updated");
                          } catch (e: any) {
                            toast.error(e?.message ?? "Could not update role");
                          }
                        }}
                      >
                        <SelectTrigger className="h-7 w-[110px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {isOwner && <SelectItem value="owner">Owner</SelectItem>}
                          {isOwner && <SelectItem value="admin">Admin</SelectItem>}
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : null}
                    {canRemoveThis && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          await removeMember(m.id);
                          toast.success("Member removed");
                        }}
                        title="Remove from team"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                    {isSelf && !isOwner && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await removeMember(m.id);
                          toast.success("You left the team");
                          onBack();
                        }}
                      >
                        Leave
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </TabsContent>

        <TabsContent value="activity" className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <ComingSoon
            icon={<Activity className="h-10 w-10 text-muted-foreground/50" />}
            title="Activity feed coming soon"
            body="Track tasks completed, projects created and member changes — all in one chronological feed."
          />
        </TabsContent>

        {isOwner && (
          <TabsContent value="settings" className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <section className="border rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-muted-foreground" /> Team settings
              </h2>
              <p className="text-xs text-muted-foreground">
                Granular permissions, team avatar upload and default workspace rules will land in a future update.
              </p>
            </section>
            <section className="border border-destructive/40 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-destructive">Danger zone</h3>
              <p className="text-xs text-muted-foreground">
                Deleting this team will unlink all shared tasks, projects and notes. Members will lose access.
              </p>
              <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4 mr-1.5" /> Delete team
              </Button>
            </section>
          </TabsContent>
        )}

        {isOwner && (
          <TabsContent value="billing" className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
            <ComingSoon
              icon={<BarChart3 className="h-10 w-10 text-muted-foreground/50" />}
              title="Billing coming soon"
              body="Manage seats, payment method and invoices once team plans launch."
            />
          </TabsContent>
        )}
      </Tabs>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this team?</AlertDialogTitle>
            <AlertDialogDescription>
              All shared tasks, projects and notes attached to this team will be unlinked. Members will lose access. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground">
              Delete team
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ComingSoon({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="border border-dashed rounded-xl p-12 text-center space-y-3 max-w-xl mx-auto">
      <div className="flex justify-center">{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function PendingInviteRow({
  email,
  role,
  link,
  onRevoke,
}: {
  email: string | null;
  role?: TeamRole;
  link: string;
  onRevoke?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("Link copied");
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <li className="flex items-center gap-2 text-sm">
      <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <span className="flex-1 truncate">
        {email ?? <span className="text-muted-foreground italic">Open link</span>}
      </span>
      {role && (
        <span
          className={cn(
            "text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded shrink-0",
            ROLE_META[role].chip,
          )}
        >
          {ROLE_META[role].label}
        </span>
      )}
      <Button variant="ghost" size="sm" onClick={copy} className="gap-1.5">
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy link"}
      </Button>
      {onRevoke && (
        <Button variant="ghost" size="icon" onClick={onRevoke}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </li>
  );
}
