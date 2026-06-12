import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Sun, Moon, Loader2, Mail, Check } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/app/UserAvatar";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useProfile } from "@/hooks/useProfile";
import { useTheme } from "@/hooks/useTheme";
import {
  useSettings,
  type LandingView,
  type WeekStart,
  type TimeFormat,
} from "@/hooks/useSettings";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default function Settings() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { displayName: currentDisplayName } = useCurrentUserDisplay();
  const { avatarSeed } = useProfile(user?.id);
  const { theme, setTheme } = useTheme();
  const {
    landingView,
    setLandingView,
    weekStart,
    setWeekStart,
    timeFormat,
    setTimeFormat,
  } = useSettings();

  const [displayName, setDisplayName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(currentDisplayName);
    setSavedName(currentDisplayName);
  }, [currentDisplayName]);

  const dirty = displayName.trim() !== savedName.trim();

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName.trim() || null })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error("Could not save display name", { description: error.message });
      return;
    }
    setSavedName(displayName.trim());
    toast.success("Display name updated");
  };

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background overflow-y-auto">
      <div className="border-b border-border bg-card">
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className={cn("p-2 rounded-lg hover:bg-muted transition-colors", focusRing)}
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="text-lg font-semibold text-foreground">Settings</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-10">
        {/* Profile */}
        <Section title="Profile">
          <div className="rounded-xl border border-border bg-card p-5 space-y-5">
            <div className="flex items-center gap-4">
              <UserAvatar
                seed={avatarSeed ?? user.email ?? "user"}
                displayName={displayName || user.email || ""}
                size={56}
                className="ring-2 ring-border"
              />
              <div className="min-w-0">
                <div className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  <span className="truncate">{user.email}</span>
                </div>
                <button
                  onClick={() => navigate("/profile")}
                  className="mt-1 text-xs text-primary hover:underline"
                >
                  Edit avatar →
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="display-name"
                className="block text-xs font-medium text-muted-foreground mb-1.5"
              >
                Display name
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={100}
                  placeholder="Your name"
                  className={cn(
                    "flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm",
                    focusRing,
                  )}
                />
                <button
                  onClick={handleSave}
                  disabled={!dirty || saving}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors",
                    focusRing,
                  )}
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Save
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Used everywhere your name appears across Sotas.
              </p>
            </div>
          </div>
        </Section>

        {/* Appearance */}
        <Section title="Appearance">
          <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Dark mode</p>
              <p className="text-xs text-muted-foreground">
                Sync with the sidebar toggle — one theme everywhere.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-muted p-0.5">
              <ThemeOption
                active={theme === "light"}
                onClick={() => setTheme("light")}
                icon={<Sun className="h-3.5 w-3.5" />}
                label="Light"
              />
              <ThemeOption
                active={theme === "dark"}
                onClick={() => setTheme("dark")}
                icon={<Moon className="h-3.5 w-3.5" />}
                label="Dark"
              />
            </div>
          </div>
        </Section>

        {/* Preferences */}
        <Section title="Preferences">
          <div className="space-y-3">
            <SegmentRow
              label="Default landing view"
              description="Which view opens first when you launch Sotas."
              value={landingView}
              onChange={(v) => setLandingView(v as LandingView)}
              options={[
                { value: "inbox", label: "Inbox" },
                { value: "today", label: "Today" },
                { value: "upcoming", label: "Upcoming" },
              ]}
            />
            <SegmentRow
              label="Week starts on"
              description="Affects calendar and weekly views."
              value={weekStart}
              onChange={(v) => setWeekStart(v as WeekStart)}
              options={[
                { value: "monday", label: "Monday" },
                { value: "sunday", label: "Sunday" },
              ]}
            />
            <SegmentRow
              label="Time format"
              description="How times are displayed across the app."
              value={timeFormat}
              onChange={(v) => setTimeFormat(v as TimeFormat)}
              options={[
                { value: "24h", label: "24-hour" },
                { value: "12h", label: "12-hour" },
              ]}
            />
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ThemeOption({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
        focusRing,
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function SegmentRow({
  label,
  description,
  value,
  onChange,
  options,
}: {
  label: string;
  description?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5 shrink-0">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
              focusRing,
              value === o.value
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
