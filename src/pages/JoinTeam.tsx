import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { acceptInvitation, fetchInvitationByToken, type Team, type TeamInvitation } from "@/hooks/useTeams";
import { Button } from "@/components/ui/button";
import { Loader2, Users } from "lucide-react";
import logoUrl from "@/assets/sotas-logo.png";

export default function JoinTeam() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "ready"; team: Team; invitation: TeamInvitation }
    | { kind: "missing" }
    | { kind: "expired" }
    | { kind: "used" }
  >({ kind: "loading" });
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { invitation, team } = await fetchInvitationByToken(token);
      if (!invitation || !team) {
        setState({ kind: "missing" });
        return;
      }
      if (invitation.accepted_at) {
        setState({ kind: "used" });
        return;
      }
      if (new Date(invitation.expires_at) < new Date()) {
        setState({ kind: "expired" });
        return;
      }
      setState({ kind: "ready", team, invitation });
    })();
  }, [token]);

  const handleAccept = async () => {
    if (!user || !token) {
      navigate(`/auth?redirect=/join/${token}`);
      return;
    }
    setAccepting(true);
    try {
      const result = await acceptInvitation(token, user.id);
      if (result) {
        toast.success("You joined the team!");
        navigate("/inbox");
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not join team");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="w-full max-w-md border rounded-2xl p-8 space-y-6 shadow-brand-sm">
        <div className="flex justify-center">
          <img src={logoUrl} alt="Sotas" className="h-10" />
        </div>

        {state.kind === "loading" || authLoading ? (
          <div className="text-center py-8">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
          </div>
        ) : state.kind === "missing" ? (
          <div className="text-center space-y-2">
            <h1 className="text-lg font-semibold">Invitation not found</h1>
            <p className="text-sm text-muted-foreground">
              This invite link is invalid or has been revoked.
            </p>
          </div>
        ) : state.kind === "expired" ? (
          <div className="text-center space-y-2">
            <h1 className="text-lg font-semibold">Invitation expired</h1>
            <p className="text-sm text-muted-foreground">
              Ask the team owner to send you a new one.
            </p>
          </div>
        ) : state.kind === "used" ? (
          <div className="text-center space-y-2">
            <h1 className="text-lg font-semibold">Invitation already used</h1>
            <p className="text-sm text-muted-foreground">
              If you should be in this team, ask the owner to invite you again.
            </p>
          </div>
        ) : (
          <>
            <div className="text-center space-y-2">
              <div
                className="h-14 w-14 rounded-xl mx-auto flex items-center justify-center text-white font-semibold text-xl"
                style={{ backgroundColor: state.team.color }}
              >
                {state.team.name[0]?.toUpperCase()}
              </div>
              <h1 className="text-lg font-semibold">Join {state.team.name}</h1>
              <p className="text-sm text-muted-foreground flex items-center justify-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                You've been invited as a {state.invitation.role}.
              </p>
            </div>

            {!user ? (
              <div className="space-y-2">
                <Button className="w-full btn-sotas" onClick={handleAccept}>
                  Sign in to accept
                </Button>
                <p className="text-xs text-center text-muted-foreground">
                  You'll come back here once signed in.
                </p>
              </div>
            ) : (
              <Button className="w-full btn-sotas" onClick={handleAccept} disabled={accepting}>
                {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Accept invitation"}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
