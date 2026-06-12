import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/microsoft_teams";

interface MEvent {
  id: string;
  subject?: string;
  start?: { dateTime?: string; timeZone?: string };
  end?: { dateTime?: string; timeZone?: string };
  isAllDay?: boolean;
  webLink?: string;
  organizer?: { emailAddress?: { name?: string; address?: string } };
  location?: { displayName?: string };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Require authenticated caller — prevents anonymous calendar data exfiltration.
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ connected: false, events: [], error: "unauthenticated" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const token = authHeader.replace("Bearer ", "");
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const { data: claimsData, error: authErr } = await supabaseUser.auth.getClaims(token);
    if (authErr || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ connected: false, events: [], error: "unauthenticated" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Pro plan gating — external calendars are Pro-only.
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: isPro } = await supabaseAdmin.rpc("is_pro", { _user_id: claimsData.claims.sub });
    if (!isPro) {
      return new Response(
        JSON.stringify({ connected: false, events: [], error: "pro_required" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const TEAMS_API_KEY = Deno.env.get("MICROSOFT_TEAMS_API_KEY") ?? Deno.env.get("TEAMS_API_KEY");

    if (!LOVABLE_API_KEY || !TEAMS_API_KEY) {
      return new Response(
        JSON.stringify({ connected: false, events: [], error: "not_connected" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const url = new URL(req.url);
    const startDateTime = url.searchParams.get("startDateTime");
    const endDateTime = url.searchParams.get("endDateTime");
    if (!startDateTime || !endDateTime) {
      return new Response(JSON.stringify({ error: "startDateTime and endDateTime are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const params = new URLSearchParams({
      startDateTime,
      endDateTime,
      $orderby: "start/dateTime",
      $top: "250",
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    let res: Response;
    try {
      res = await fetch(`${GATEWAY_URL}/me/calendarView?${params}`, {
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "X-Connection-Api-Key": TEAMS_API_KEY,
          Prefer: 'outlook.timezone="UTC"',
        },
        signal: controller.signal,
      });
    } catch (e) {
      clearTimeout(timeoutId);
      const aborted = (e as Error)?.name === "AbortError";
      console.error("Microsoft gateway fetch failed", aborted ? "timeout" : e);
      return new Response(
        JSON.stringify({ connected: true, events: [], error: aborted ? "gateway_timeout" : "gateway_unreachable" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    clearTimeout(timeoutId);

    if (!res.ok) {
      const body = await res.text();
      console.error("Microsoft gateway error", res.status, body);
      return new Response(
        JSON.stringify({ connected: true, events: [], error: `gateway_${res.status}` }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await res.json();
    const events = (data.value as MEvent[] | undefined ?? []).map((e) => {
      // Microsoft returns dateTime without trailing Z when timeZone is UTC; normalize.
      const toIso = (dt?: string) => {
        if (!dt) return "";
        return /Z$|[+-]\d{2}:?\d{2}$/.test(dt) ? dt : `${dt}Z`;
      };
      return {
        id: e.id,
        title: e.subject ?? "(No title)",
        start: toIso(e.start?.dateTime),
        end: toIso(e.end?.dateTime),
        allDay: !!e.isAllDay,
        source: "microsoft" as const,
        url: e.webLink,
        organizer: e.organizer?.emailAddress?.name ?? e.organizer?.emailAddress?.address,
        location: e.location?.displayName,
      };
    });

    return new Response(JSON.stringify({ connected: true, events }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("calendar-microsoft error", err);
    const msg = err instanceof Error ? err.message : "unknown";
    return new Response(JSON.stringify({ connected: false, events: [], error: msg }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
