import { useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar, Mail, Link2, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExternalCalendar, useExternalCalendarVisibility } from "@/hooks/useExternalCalendar";
import { useMemo } from "react";

interface Connector {
  id: string;
  name: string;
  description: string;
  icon: typeof Calendar;
  color: string;
  bgColor: string;
  status: "available" | "coming-soon";
}

const CONNECTORS: Connector[] = [
  {
    id: "google-calendar",
    name: "Google Calendar",
    description: "See your Personal events alongside your tasks in Today.",
    icon: Calendar,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    status: "available",
  },
  {
    id: "outlook",
    name: "Outlook Calendar",
    description: "See your Work events (Outlook / Teams) in the Today view.",
    icon: Calendar,
    color: "text-sky-500",
    bgColor: "bg-sky-500/10",
    status: "available",
  },
];

function StatusBadge({ kind }: { kind: "connected" | "available" | "coming-soon" }) {
  const map = {
    connected: { cls: "bg-emerald-500/15 text-emerald-500", icon: Check, label: "Connected" },
    available: { cls: "bg-muted text-muted-foreground", icon: null, label: "Not connected" },
    "coming-soon": { cls: "bg-amber-500/15 text-amber-500", icon: Clock, label: "Coming soon" },
  } as const;
  const { cls, icon: Icon, label } = map[kind];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        cls,
      )}
    >
      {Icon && <Icon className="h-3 w-3" />}
      {label}
    </span>
  );
}

export default function Connections() {
  const navigate = useNavigate();
  // Use a wide range so we always get a connection-status answer from the edge functions.
  const range = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(start.getDate() - 1);
    const end = new Date(now);
    end.setDate(end.getDate() + 7);
    return { start, end };
  }, []);
  const { googleConnected, microsoftConnected } = useExternalCalendar(range.start, range.end);
  const { hidden, setHidden } = useExternalCalendarVisibility();

  const isConnected = (id: string) => {
    if (id === "google-calendar") return googleConnected === true;
    if (id === "outlook") return microsoftConnected === true;
    return false;
  };

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        </div>

        <div>
          <h1 className="text-xl font-semibold text-foreground">Connections</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connect your calendars and apps to keep everything in sync.
          </p>
        </div>

        {/* Calendar visibility toggle */}
        <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">Show external events in Today</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              When off, connected calendar events are hidden from the Today calendar.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setHidden(!hidden)}
            className="shrink-0"
          >
            {hidden ? "Show events" : "Hide events"}
          </Button>
        </div>

        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Integrations
          </h2>
          <div className="grid gap-3">
            {CONNECTORS.map((c) => {
              const connected = isConnected(c.id);
              const comingSoon = c.status === "coming-soon";
              const badgeKind: "connected" | "available" | "coming-soon" = connected
                ? "connected"
                : comingSoon
                ? "coming-soon"
                : "available";

              return (
                <div
                  key={c.id}
                  className={cn(
                    "flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors",
                    connected
                      ? "border-emerald-500/30"
                      : comingSoon
                      ? "border-border opacity-70"
                      : "border-border hover:border-primary/30",
                  )}
                >
                  <div className={`h-10 w-10 rounded-lg ${c.bgColor} flex items-center justify-center shrink-0`}>
                    <c.icon className={`h-5 w-5 ${c.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">{c.name}</h3>
                      <StatusBadge kind={badgeKind} />
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{c.description}</p>
                  </div>
                  {comingSoon ? (
                    <Button variant="outline" size="sm" disabled className="shrink-0">
                      Coming soon
                    </Button>
                  ) : connected ? (
                    <Button variant="outline" size="sm" disabled className="shrink-0 text-emerald-500 border-emerald-500/30">
                      <Check className="h-3.5 w-3.5 mr-1" />
                      Active
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled className="shrink-0" title="Set up this connection from your Lovable workspace settings">
                      Connect in settings
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground/80 px-1">
            Google Calendar and Outlook are wired through the workspace connector. Other integrations are on the roadmap.
          </p>
        </section>
      </div>
    </div>
  );
}
