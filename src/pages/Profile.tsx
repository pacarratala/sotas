import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, User, Calendar, Shield, Check, Loader2, Bug } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { FunkyAvatar, getAvatarIndices, FRUIT_NAMES, EXPRESSION_NAMES, POSTURE_NAMES } from "@/components/app/FunkyAvatar";
import { UserAvatar } from "@/components/app/UserAvatar";
import { useSettings, type AvatarSize, AVATAR_SIZE_PX } from "@/hooks/useSettings";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { PlannerPreferencesSection } from "@/components/app/PlannerPreferencesSection";
import { PlanSection } from "@/components/app/PlanSection";

/* 16 avatar seeds — each maps to a unique fruit/veggie (fruitIdx 0–15) */
const AVATAR_SEEDS = [
  "kiwi", "kilo", "mango", "seed4",
  "hotel", "echo", "pineapple", "cherry",
  "delta", "juliet", "apple", "banana",
  "spinach", "carrot", "pepper", "strawberry",
];

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default function Profile() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { funkyAvatars, setFunkyAvatars, avatarSize, setAvatarSize, defaultWorkspace, setDefaultWorkspace } = useSettings();

  const [displayName, setDisplayName] = useState("");
  const [avatarSeed, setAvatarSeed] = useState("");
  const [savedSeed, setSavedSeed] = useState("");
  const [saving, setSaving] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  const avatarChanged = avatarSeed !== savedSeed;
  const indices = useMemo(() => getAvatarIndices(avatarSeed), [avatarSeed]);

  // Load profile data
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", user.id)
        .single();
      setDisplayName(data?.display_name ?? user.user_metadata?.display_name ?? user.email?.split("@")[0] ?? "");
      const seed = data?.avatar_url ?? user.email ?? "user";
      setAvatarSeed(seed);
      setSavedSeed(seed);
      setProfileLoaded(true);
    };
    load();
  }, [user]);

  const handleSave = async (retryCount = 0) => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName.trim() || null, avatar_url: avatarSeed })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      const code = error.code ?? "UNKNOWN";
      const isRetryable = ["PGRST301", "408", "500", "502", "503", "504"].includes(code) || error.message?.includes("timeout");
      if (isRetryable && retryCount < 2) {
        toast.error(`Save failed (${code}) — retrying…`, { duration: 2000 });
        setTimeout(() => handleSave(retryCount + 1), 1500);
        return;
      }
      setAvatarSeed(savedSeed);
      toast.error("Could not save avatar — reverted", {
        description: `Error ${code}: ${error.message}`,
        action: { label: "Retry", onClick: () => { setAvatarSeed(avatarSeed); handleSave(0); } },
        duration: 8000,
      });
    } else {
      setSavedSeed(avatarSeed);
      toast.success("Profile saved");
    }
  };

  if (authLoading || !user || !profileLoaded) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const email = user.email ?? "—";
  const provider = user.app_metadata?.provider ?? "email";
  const createdAt = user.created_at ? format(parseISO(user.created_at), "MMM d, yyyy") : "—";
  const lastSignIn = user.last_sign_in_at ? format(parseISO(user.last_sign_in_at), "MMM d, yyyy 'at' h:mm a") : "—";

  return (
    <div className="min-h-screen bg-background overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className={cn("p-2 rounded-lg hover:bg-muted transition-colors", focusRing)}
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="text-lg font-semibold text-foreground">Profile</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-8">
        {/* Settings section */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider">Settings</h2>
          <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Funky avatars</p>
              <p className="text-xs text-muted-foreground">Use colorful generated avatars instead of plain initials</p>
            </div>
            <button
              role="switch"
              aria-checked={funkyAvatars}
              onClick={() => setFunkyAvatars(!funkyAvatars)}
              className={cn(
                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                focusRing,
                funkyAvatars ? "bg-primary" : "bg-muted-foreground/30"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                  funkyAvatars ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>
          {/* Avatar size */}
          <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Avatar size</p>
              <p className="text-xs text-muted-foreground">Adjust avatar display across the app</p>
            </div>
            <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5">
              {(["compact", "standard", "large"] as AvatarSize[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setAvatarSize(s)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-medium transition-colors capitalize",
                    focusRing,
                    avatarSize === s
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  aria-pressed={avatarSize === s}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          {/* Default workspace */}
          <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Default workspace</p>
              <p className="text-xs text-muted-foreground">Which view to land on when you open Sotas</p>
            </div>
            <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5">
              {(["work", "personal", "all"] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setDefaultWorkspace(w)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-medium transition-colors capitalize",
                    focusRing,
                    defaultWorkspace === w
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  aria-pressed={defaultWorkspace === w}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
          {/* Replay onboarding tour */}
          <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Onboarding tour</p>
              <p className="text-xs text-muted-foreground">Replay the 3-step intro to Templates, Cockpit and time-tracking.</p>
            </div>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("sotas:replay-tour"))}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-medium bg-secondary hover:bg-secondary/80 transition-colors",
                focusRing
              )}
            >
              Replay tour
            </button>
          </div>
        </section>

        <PlanSection />

        <PlannerPreferencesSection />

        {/* Avatar section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider">Avatar</h2>
            <button
              onClick={() => setShowDebug((v) => !v)}
              className={cn("p-1.5 rounded-md text-muted-foreground/40 hover:text-muted-foreground transition-colors", focusRing)}
              aria-label="Toggle debug info"
            >
              <Bug className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-5">
            <UserAvatar seed={avatarSeed} displayName={displayName || user?.email || ""} size={72} className="ring-2 ring-border" />
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">{funkyAvatars ? "Choose your avatar style" : "Funky avatars are disabled"}</p>
              {funkyAvatars && avatarChanged && (
                <button
                  onClick={() => handleSave()}
                  disabled={saving}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors",
                    focusRing
                  )}
                >
                  {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  Confirm avatar
                </button>
              )}
            </div>
          </div>

          {/* Debug panel */}
          {showDebug && funkyAvatars && (
            <div className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/30 p-3 text-xs font-mono text-muted-foreground space-y-1">
              <p className="font-sans font-semibold text-foreground/60 text-[11px] uppercase tracking-wider mb-1.5">Debug — Avatar Indices</p>
              <p>seed: <span className="text-foreground">"{avatarSeed}"</span></p>
              <p>fruitIdx: <span className="text-foreground">{indices.fruitIdx}</span> → <span className="text-primary">{FRUIT_NAMES[indices.fruitIdx]}</span></p>
              <p>exprIdx: <span className="text-foreground">{indices.exprIdx}</span> → <span className="text-primary">{EXPRESSION_NAMES[indices.exprIdx]}</span></p>
              <p>postureIdx: <span className="text-foreground">{indices.postureIdx}</span> → <span className="text-primary">{POSTURE_NAMES[indices.postureIdx]}</span></p>
            </div>
          )}

          {funkyAvatars && (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 sm:gap-2 justify-items-center">
                {AVATAR_SEEDS.map((seed) => {
                  const selected = avatarSeed === seed;
                  const indices = getAvatarIndices(seed);
                  return (
                    <div key={seed} className="flex flex-col items-center gap-1">
                      <button
                        onClick={() => setAvatarSeed(seed)}
                        className={cn(
                          "relative rounded-full p-0.5 transition-all",
                          focusRing,
                          selected
                            ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-110"
                            : "hover:scale-105 opacity-70 hover:opacity-100"
                        )}
                        aria-label={`Select avatar ${FRUIT_NAMES[indices.fruitIdx]}`}
                        aria-pressed={selected}
                      >
                        <FunkyAvatar seed={seed} size={48} />
                        {selected && (
                          <div className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                            <Check className="h-2.5 w-2.5 text-primary-foreground" />
                          </div>
                        )}
                      </button>
                      <span className="text-[10px] text-muted-foreground truncate max-w-[56px] text-center sm:hidden">
                        {FRUIT_NAMES[indices.fruitIdx]}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => setAvatarSeed(user.email ?? "user")}
                className={cn(
                  "text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2",
                  focusRing
                )}
              >
                Use my email-based avatar
              </button>
            </>
          )}
        </section>

        {/* Display name */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider">Display Name</h2>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={cn(
              "w-full max-w-sm px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/50",
              focusRing
            )}
            placeholder="Your name"
            aria-label="Display name"
            maxLength={100}
          />
        </section>

        {/* Account info (read-only) */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider">Account</h2>
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            <InfoRow icon={<Mail className="h-4 w-4" />} label="Email" value={email} />
            <InfoRow icon={<Shield className="h-4 w-4" />} label="Auth provider" value={provider.charAt(0).toUpperCase() + provider.slice(1)} />
            <InfoRow icon={<Calendar className="h-4 w-4" />} label="Joined" value={createdAt} />
            <InfoRow icon={<User className="h-4 w-4" />} label="Last sign in" value={lastSignIn} />
          </div>
        </section>

        {/* Save button */}
        <div className="flex justify-end pt-2">
          <button
            onClick={() => handleSave()}
            disabled={saving}
            className={cn(
              "inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors",
              focusRing
            )}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="text-muted-foreground/60">{icon}</span>
      <span className="text-sm font-medium text-muted-foreground w-28 shrink-0">{label}</span>
      <span className="text-sm text-foreground truncate">{value}</span>
    </div>
  );
}
