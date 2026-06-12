import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/hooks/useWorkspace";

export type ExternalEventSource = "google" | "microsoft";

export interface ExternalEvent {
  id: string;
  title: string;
  /** ISO datetime (or YYYY-MM-DD for all-day) */
  start: string;
  end: string;
  allDay: boolean;
  source: ExternalEventSource;
  url?: string;
  organizer?: string;
  location?: string;
}

interface FetchResult {
  connected: boolean;
  events: ExternalEvent[];
  error?: string;
}

const HIDE_KEY = "sotas_external_calendar_hidden";

export function useExternalCalendarVisibility() {
  const [hidden, setHiddenRaw] = useState<boolean>(() => {
    try { return localStorage.getItem(HIDE_KEY) === "1"; } catch { return false; }
  });
  const setHidden = (v: boolean) => {
    setHiddenRaw(v);
    try { localStorage.setItem(HIDE_KEY, v ? "1" : "0"); } catch { /* ignore */ }
  };
  return { hidden, setHidden };
}

/**
 * Fetches external calendar events for the current workspace.
 * - Personal → Google Calendar
 * - Work → Microsoft Teams / Outlook
 * - All → both
 */
export function useExternalCalendar(rangeStart: Date, rangeEnd: Date) {
  const { workspace } = useWorkspace();
  const { hidden } = useExternalCalendarVisibility();
  const [events, setEvents] = useState<ExternalEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const [microsoftConnected, setMicrosoftConnected] = useState<boolean | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [microsoftError, setMicrosoftError] = useState<string | null>(null);

  const startIso = rangeStart.toISOString();
  const endIso = rangeEnd.toISOString();

  useEffect(() => {
    if (hidden) {
      setEvents([]);
      return;
    }

    let cancelled = false;
    const wantGoogle = workspace === "personal" || workspace === "all";
    const wantMicrosoft = workspace === "work" || workspace === "all";

    async function run() {
      setLoading(true);
      const all: ExternalEvent[] = [];

      // supabase.functions.invoke doesn't support GET query params cleanly; use fetch instead.
      const projectUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const anon = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
      const { data: { session } } = await supabase.auth.getSession();
      const authHeader = session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      const headers: Record<string, string> = {
        apikey: anon,
        ...authHeader,
      };

      const fetches: Promise<FetchResult | null>[] = [];

      if (wantGoogle) {
        const u = `${projectUrl}/functions/v1/calendar-google?timeMin=${encodeURIComponent(startIso)}&timeMax=${encodeURIComponent(endIso)}`;
        fetches.push(
          fetch(u, { headers }).then((r) => r.json()).catch(() => null),
        );
      } else {
        fetches.push(Promise.resolve(null));
      }

      if (wantMicrosoft) {
        const u = `${projectUrl}/functions/v1/calendar-microsoft?startDateTime=${encodeURIComponent(startIso)}&endDateTime=${encodeURIComponent(endIso)}`;
        fetches.push(
          fetch(u, { headers }).then((r) => r.json()).catch(() => null),
        );
      } else {
        fetches.push(Promise.resolve(null));
      }

      const [g, m] = await Promise.all(fetches);

      if (cancelled) return;

      if (wantGoogle) {
        setGoogleConnected(g?.connected ?? false);
        setGoogleError((g?.error as string | undefined) ?? null);
        if (g?.events) all.push(...g.events);
      } else {
        setGoogleConnected(null);
        setGoogleError(null);
      }
      if (wantMicrosoft) {
        setMicrosoftConnected(m?.connected ?? false);
        setMicrosoftError((m?.error as string | undefined) ?? null);
        if (m?.events) all.push(...m.events);
      } else {
        setMicrosoftConnected(null);
        setMicrosoftError(null);
      }

      setEvents(all);
      setLoading(false);
    }

    run();
    return () => { cancelled = true; };
  }, [startIso, endIso, workspace, hidden]);

  return {
    events,
    loading,
    googleConnected,
    microsoftConnected,
    googleError,
    microsoftError,
    workspace,
    hidden,
  };
}
