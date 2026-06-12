// Public (JWT-required) endpoint for users to redeem a Pro key.
// All validation runs server-side. No client can bypass.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Accept both the legacy SHYFT- prefix and the new SOTAS- prefix so previously issued keys still redeem.
const KEY_REGEX = /^(?:SOTAS|SHYFT)-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

// Plan tier ranking — higher tier blocks lower-tier redemption.
const PLAN_RANK: Record<string, number> = {
  free: 0,
  pro_monthly: 1,
  team_monthly: 2,
  pro_annual: 3,
  team_annual: 4,
  pro_lifetime: 5,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "unauthenticated" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data: ud } = await userClient.auth.getUser();
    const user = ud?.user;
    if (!user) return json({ error: "unauthenticated" }, 401);

    const admin = createClient(url, service);
    const body = await req.json().catch(() => ({}));
    const raw = String(body?.code ?? "").trim().toUpperCase();

    if (!KEY_REGEX.test(raw)) return json({ error: "invalid_format" }, 400);

    const { data: key } = await admin.from("pro_keys").select("*").eq("code", raw).maybeSingle();
    if (!key) return json({ error: "not_found" }, 404);
    if (key.is_revoked) return json({ error: "revoked" }, 400);
    if (key.expires_at && new Date(key.expires_at).getTime() < Date.now()) return json({ error: "expired" }, 400);
    if (key.current_uses >= key.max_uses) return json({ error: "exhausted" }, 400);

    // Already redeemed by this user?
    const { data: existing } = await admin.from("pro_key_redemptions")
      .select("id").eq("pro_key_id", key.id).eq("user_id", user.id).is("reverted_at", null).maybeSingle();
    if (existing) return json({ error: "already_owned" }, 400);

    // Plan tier check
    const { data: profile } = await admin.from("profiles").select("plan, plan_expires_at").eq("id", user.id).maybeSingle();
    const currentPlan = profile?.plan ?? "free";
    const currentRank = PLAN_RANK[currentPlan] ?? 0;
    const newRank = PLAN_RANK[key.plan_type] ?? 0;
    if (currentRank >= newRank && currentPlan !== "free") {
      return json({ error: "downgrade_blocked", current_plan: currentPlan }, 400);
    }

    // Compute granted_until from plan_duration_days (null = lifetime)
    const grantedUntil = key.plan_duration_days != null
      ? new Date(Date.now() + key.plan_duration_days * 24 * 60 * 60 * 1000).toISOString()
      : null;

    // Insert redemption + bump count + update profile
    const { error: insErr } = await admin.from("pro_key_redemptions").insert({
      pro_key_id: key.id, user_id: user.id, plan_type: key.plan_type, granted_until: grantedUntil,
    });
    if (insErr) {
      console.error("redemption insert error:", insErr);
      return json({ error: "redemption_failed" }, 500);
    }

    await admin.from("pro_keys").update({ current_uses: key.current_uses + 1 }).eq("id", key.id);

    await admin.from("profiles").update({
      plan: key.plan_type,
      plan_expires_at: grantedUntil,
      plan_source: "pro_key",
    }).eq("id", user.id);

    return json({
      ok: true,
      plan: key.plan_type,
      plan_expires_at: grantedUntil,
      label: key.label,
    });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
