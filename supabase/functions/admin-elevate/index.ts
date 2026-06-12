// Issues a 30-minute elevated admin session after re-verifying the user's password.
// Server-side enforcement: only callers with role admin/super_admin get a session.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SESSION_MINUTES = 30;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "unauthenticated" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // 1. Resolve caller
    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ error: "unauthenticated" }, 401);
    const user = userData.user;

    // 2. Role check (server-side, source of truth)
    const admin = createClient(url, service);
    const { data: roleRows } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"]);
    if (!roleRows || roleRows.length === 0) {
      // Don't reveal the panel exists.
      return json({ error: "not_found" }, 404);
    }

    // 3. Re-verify password
    const body = await req.json().catch(() => ({}));
    const password = String(body?.password ?? "");
    if (!password || !user.email) return json({ error: "invalid_credentials" }, 400);

    const verify = createClient(url, anon);
    const { error: vErr } = await verify.auth.signInWithPassword({ email: user.email, password });
    if (vErr) {
      await admin.from("admin_logs").insert({
        actor_id: user.id,
        action: "admin.elevate.failed",
        ip: req.headers.get("x-forwarded-for") ?? null,
        user_agent: req.headers.get("user-agent") ?? null,
      });
      return json({ error: "invalid_credentials" }, 401);
    }

    // 4. Create elevated session
    const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60_000).toISOString();
    const { error: insErr } = await admin.from("admin_sessions").insert({
      user_id: user.id,
      token,
      expires_at: expiresAt,
      ip: req.headers.get("x-forwarded-for") ?? null,
      user_agent: req.headers.get("user-agent") ?? null,
    });
    if (insErr) return json({ error: "session_failed" }, 500);

    await admin.from("admin_logs").insert({
      actor_id: user.id,
      action: "admin.elevate.success",
      ip: req.headers.get("x-forwarded-for") ?? null,
      user_agent: req.headers.get("user-agent") ?? null,
    });

    return json({ token, expires_at: expiresAt });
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
