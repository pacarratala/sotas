// Admin action router. Verifies (1) caller role, (2) active elevated session,
// (3) for destructive actions, re-verifies password. Logs everything to admin_logs.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const REQUIRES_PASSWORD = new Set([
  "grant_role", "revoke_role", "delete_user",
  "pro_key_generate", "pro_key_reveal", "pro_key_revoke",
  "user_create", "user_delete", "user_suspend", "user_grant_pro",
  "user_revert_free", "user_promote_admin", "user_demote_admin",
  "user_anonymize", "user_export_csv", "user_export_data",
  "impersonate_start",
]);

const REQUIRES_SUPER_ADMIN = new Set([
  "grant_role", "revoke_role", "delete_user",
  "user_promote_admin", "user_demote_admin",
]);

// Unambiguous alphabet (no 0/O/1/I)
const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateKeyCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g++) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    let s = "";
    for (let i = 0; i < 4; i++) s += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
    groups.push(s);
  }
  return `SOTAS-${groups[0]}-${groups[1]}-${groups[2]}`;
}

function generateTempPassword(): string {
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const sym = "!@#$%&*";
  const all = lower + upper + digits + sym;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = "";
  s += upper[bytes[0] % upper.length];
  s += lower[bytes[1] % lower.length];
  s += digits[bytes[2] % digits.length];
  s += sym[bytes[3] % sym.length];
  for (let i = 4; i < 16; i++) s += all[bytes[i] % all.length];
  return s;
}

function generateOpaqueToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const VALID_PLAN_TYPES = new Set([
  "pro_monthly", "pro_annual", "pro_lifetime", "team_monthly", "team_annual",
]);
const VALID_USER_PLANS = new Set(["free", ...VALID_PLAN_TYPES]);

function csvEscape(v: unknown): string {
  if (v == null) return "";
  let s = String(v);
  // Prevent CSV formula injection (Excel/LibreOffice) — prefix risky leading chars.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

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
    const { data: userData } = await userClient.auth.getUser();
    const user = userData?.user;
    if (!user) return json({ error: "unauthenticated" }, 401);

    const admin = createClient(url, service);

    // Role check
    const { data: roleRows } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);
    const roles = (roleRows ?? []).map((r) => r.role as string);
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");
    const isSuperAdmin = roles.includes("super_admin");

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const payload = body?.payload ?? {};
    const sessionToken = String(body?.session_token ?? "");
    const password = String(body?.password ?? "");

    // "whoami" is a lightweight role probe used by every authenticated user
    // to decide whether to render admin UI. Non-admins get an empty roles
    // array instead of a 404, so the client doesn't surface a runtime error.
    if (action === "whoami") {
      return json({ user_id: user.id, email: user.email, roles });
    }

    // All other actions require admin privileges.
    if (!isAdmin) return json({ error: "not_found" }, 404);

    // Session check
    if (action !== "whoami") {
      if (!sessionToken) return json({ error: "session_required" }, 401);

      const { data: sess } = await admin
        .from("admin_sessions")
        .select("id, expires_at, revoked_at")
        .eq("user_id", user.id)
        .eq("token", sessionToken)
        .maybeSingle();
      if (!sess || sess.revoked_at || new Date(sess.expires_at).getTime() <= Date.now()) {
        return json({ error: "session_invalid" }, 401);
      }
    }

    // Privileged-only
    if (REQUIRES_SUPER_ADMIN.has(action) && !isSuperAdmin) {
      return json({ error: "forbidden" }, 403);
    }

    // Re-confirm password for destructive ops
    if (REQUIRES_PASSWORD.has(action)) {
      if (!password || !user.email) return json({ error: "password_required" }, 400);
      const verify = createClient(url, anon);
      const { error: vErr } = await verify.auth.signInWithPassword({ email: user.email, password });
      if (vErr) {
        await admin.from("admin_logs").insert({
          actor_id: user.id, action: `${action}.denied`,
          metadata: { reason: "bad_password" },
          ip: req.headers.get("x-forwarded-for") ?? null,
          user_agent: req.headers.get("user-agent") ?? null,
        });
        return json({ error: "invalid_password" }, 401);
      }
    }

    const ip = req.headers.get("x-forwarded-for") ?? null;
    const ua = req.headers.get("user-agent") ?? null;

    const logAction = async (act: string, target_type?: string, target_id?: string | null, metadata: Record<string, unknown> = {}) => {
      await admin.from("admin_logs").insert({
        actor_id: user.id, action: act, target_type: target_type ?? null,
        target_id: target_id ?? null, metadata, ip, user_agent: ua,
      });
    };

    // Helper: ensure target is not a super_admin (unless caller is super_admin)
    const guardTargetRole = async (targetId: string): Promise<{ ok: true; targetRoles: string[] } | { ok: false; err: any }> => {
      const { data: tRoles } = await admin.from("user_roles").select("role").eq("user_id", targetId);
      const targetRoles = (tRoles ?? []).map((r) => r.role as string);
      if (targetRoles.includes("super_admin") && !isSuperAdmin) {
        return { ok: false, err: json({ error: "insufficient_role" }, 403) };
      }
      return { ok: true, targetRoles };
    };

    // ============ ACTIONS ============
    switch (action) {
      case "whoami":
        return json({ user_id: user.id, email: user.email, roles });

      // ============ USERS — list & details ============

      case "user_list":
      case "list_users": {
        const search = String(payload?.search ?? "").trim().toLowerCase();
        const planFilter = String(payload?.plan ?? "all");
        const statusFilter = String(payload?.status ?? "all"); // active | suspended | deleted | all
        const createdWithin = String(payload?.created_within ?? "all"); // 7 | 30 | all
        const sortBy = String(payload?.sort ?? "created_desc");
        const page = Math.max(1, Number(payload?.page ?? 1));
        const perPage = Math.max(10, Math.min(100, Number(payload?.per_page ?? 25)));

        // Fetch all auth users (up to 1000)
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        let users = list?.users ?? [];

        // Search
        if (search) {
          users = users.filter((u) => (u.email ?? "").toLowerCase().includes(search));
        }
        // Created within
        if (createdWithin !== "all") {
          const days = Number(createdWithin);
          const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
          users = users.filter((u) => new Date(u.created_at).getTime() >= cutoff);
        }

        const userIds = users.map((u) => u.id);
        const [{ data: profilesRows }, { data: roleRowsAll }, { data: taskCounts }] = await Promise.all([
          admin.from("profiles").select("id, display_name, plan, plan_expires_at, plan_source, suspended_at, anonymized_at, deleted_at, avatar_url").in("id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]),
          admin.from("user_roles").select("user_id, role").in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]),
          admin.from("tasks").select("user_id").in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]),
        ]);

        const profByUser = new Map<string, any>();
        for (const p of profilesRows ?? []) profByUser.set(p.id, p);
        const rolesByUser = new Map<string, string[]>();
        for (const r of roleRowsAll ?? []) {
          const arr = rolesByUser.get(r.user_id) ?? [];
          arr.push(r.role);
          rolesByUser.set(r.user_id, arr);
        }
        const taskCountByUser = new Map<string, number>();
        for (const t of taskCounts ?? []) {
          taskCountByUser.set(t.user_id, (taskCountByUser.get(t.user_id) ?? 0) + 1);
        }

        let enriched = users.map((u) => {
          const p = profByUser.get(u.id) ?? {};
          const status = p.deleted_at ? "deleted" : p.suspended_at ? "suspended" : "active";
          return {
            id: u.id,
            email: u.email ?? null,
            display_name: p.display_name ?? null,
            avatar_url: p.avatar_url ?? null,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
            plan: p.plan ?? "free",
            plan_expires_at: p.plan_expires_at ?? null,
            plan_source: p.plan_source ?? null,
            status,
            roles: rolesByUser.get(u.id) ?? [],
            task_count: taskCountByUser.get(u.id) ?? 0,
            anonymized_at: p.anonymized_at ?? null,
          };
        });

        if (planFilter !== "all") {
          if (planFilter === "pro") {
            enriched = enriched.filter((u) => u.plan.startsWith("pro_"));
          } else if (planFilter === "team") {
            enriched = enriched.filter((u) => u.plan.startsWith("team_"));
          } else if (planFilter === "lifetime") {
            enriched = enriched.filter((u) => u.plan === "pro_lifetime");
          } else {
            enriched = enriched.filter((u) => u.plan === planFilter);
          }
        }
        if (statusFilter !== "all") enriched = enriched.filter((u) => u.status === statusFilter);

        // Sort
        enriched.sort((a, b) => {
          if (sortBy === "created_asc") return a.created_at.localeCompare(b.created_at);
          if (sortBy === "last_activity_desc") return (b.last_sign_in_at ?? "").localeCompare(a.last_sign_in_at ?? "");
          if (sortBy === "plan") return a.plan.localeCompare(b.plan);
          return b.created_at.localeCompare(a.created_at);
        });

        const total = enriched.length;
        const start = (page - 1) * perPage;
        const items = enriched.slice(start, start + perPage);
        return json({ users: items, total, page, per_page: perPage });
      }

      case "user_get": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        const [{ data: authUser }, { data: profile }, { data: tRoles }] = await Promise.all([
          admin.auth.admin.getUserById(targetId),
          admin.from("profiles").select("*").eq("id", targetId).maybeSingle(),
          admin.from("user_roles").select("role").eq("user_id", targetId),
        ]);
        if (!authUser?.user) return json({ error: "not_found" }, 404);
        const u = authUser.user;
        const targetRoles = (tRoles ?? []).map((r) => r.role as string);

        const [
          { count: tasksCreated },
          { count: tasksCompleted },
          { count: notesCount },
          { count: projectsCount },
          { count: voiceNotesCount },
          { count: focusSessions },
          { data: lastRedemption },
          { data: recentLogs },
        ] = await Promise.all([
          admin.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", targetId),
          admin.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", targetId).eq("completed", true),
          admin.from("notes").select("id", { count: "exact", head: true }).eq("user_id", targetId),
          admin.from("projects").select("id", { count: "exact", head: true }).eq("user_id", targetId),
          admin.from("voice_notes").select("id", { count: "exact", head: true }).eq("user_id", targetId),
          admin.from("time_entries").select("id", { count: "exact", head: true }).eq("user_id", targetId).not("stopped_at", "is", null),
          admin.from("pro_key_redemptions").select("id, pro_key_id, plan_type, redeemed_at, reverted_at").eq("user_id", targetId).order("redeemed_at", { ascending: false }).limit(1).maybeSingle(),
          admin.from("admin_logs").select("id, action, actor_id, metadata, created_at").eq("target_id", targetId).order("created_at", { ascending: false }).limit(20),
        ]);

        const daysSinceSignup = Math.max(1, Math.floor((Date.now() - new Date(u.created_at).getTime()) / 86400000));
        const engagementRate = Math.min(100, Math.round(((tasksCreated ?? 0) > 0 ? Math.min(daysSinceSignup, (tasksCreated ?? 0) / 2) : 0) / daysSinceSignup * 100));

        const identities = (u.identities ?? []).map((i: any) => i.provider);

        return json({
          user: {
            id: u.id,
            email: u.email,
            email_confirmed_at: u.email_confirmed_at,
            phone: u.phone,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
            last_sign_in_ip: (u as any).last_sign_in_ip ?? null,
            providers: identities.length ? identities : ["email"],
            banned_until: (u as any).banned_until ?? null,
            display_name: profile?.display_name ?? null,
            avatar_url: profile?.avatar_url ?? null,
            plan: profile?.plan ?? "free",
            plan_expires_at: profile?.plan_expires_at ?? null,
            plan_source: profile?.plan_source ?? null,
            suspended_at: profile?.suspended_at ?? null,
            suspended_reason: profile?.suspended_reason ?? null,
            anonymized_at: profile?.anonymized_at ?? null,
            deleted_at: profile?.deleted_at ?? null,
            onboarded_at: profile?.onboarded_at ?? null,
            tour_completed_at: profile?.tour_completed_at ?? null,
            roles: targetRoles,
          },
          stats: {
            tasks_created: tasksCreated ?? 0,
            tasks_completed: tasksCompleted ?? 0,
            notes: notesCount ?? 0,
            projects: projectsCount ?? 0,
            voice_notes: voiceNotesCount ?? 0,
            focus_sessions: focusSessions ?? 0,
            engagement_rate: engagementRate,
            days_since_signup: daysSinceSignup,
          },
          last_redemption: lastRedemption ?? null,
          recent_admin_logs: recentLogs ?? [],
        });
      }

      // ============ USER actions ============

      case "user_create": {
        const email = String(payload?.email ?? "").trim().toLowerCase();
        const plan = String(payload?.plan ?? "free");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email" }, 400);
        if (!VALID_USER_PLANS.has(plan)) return json({ error: "invalid_plan" }, 400);
        const tempPassword = generateTempPassword();
        const { data: created, error: cErr } = await admin.auth.admin.createUser({
          email, password: tempPassword, email_confirm: true,
        });
        if (cErr || !created?.user) return json({ error: cErr?.message ?? "create_failed" }, 400);
        if (plan !== "free") {
          await admin.from("profiles").update({ plan, plan_source: "admin_grant" }).eq("id", created.user.id);
        }
        await logAction("user_create", "user", created.user.id, { email, plan });
        return json({ ok: true, user_id: created.user.id, temp_password: tempPassword, email });
      }

      case "user_grant_pro": {
        const targetId = String(payload?.user_id ?? "");
        const plan = String(payload?.plan ?? "pro_monthly");
        const durationDays = payload?.duration_days != null ? Number(payload.duration_days) : null;
        if (!targetId || !VALID_PLAN_TYPES.has(plan)) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;
        const expiresAt = (durationDays && durationDays > 0 && plan !== "pro_lifetime")
          ? new Date(Date.now() + durationDays * 86400000).toISOString()
          : null;
        await admin.from("profiles").update({
          plan, plan_expires_at: expiresAt, plan_source: "admin_grant",
        }).eq("id", targetId);
        await logAction("user_grant_pro", "user", targetId, { plan, duration_days: durationDays });
        return json({ ok: true });
      }

      case "user_revert_free": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;
        await admin.from("profiles").update({
          plan: "free", plan_expires_at: null, plan_source: null,
        }).eq("id", targetId);
        await logAction("user_revert_free", "user", targetId);
        return json({ ok: true });
      }

      case "user_suspend": {
        const targetId = String(payload?.user_id ?? "");
        const reason = String(payload?.reason ?? "").slice(0, 500);
        if (!targetId) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;
        await admin.auth.admin.updateUserById(targetId, { ban_duration: "876000h" }); // ~100 years
        await admin.from("profiles").update({
          suspended_at: new Date().toISOString(),
          suspended_by: user.id,
          suspended_reason: reason || null,
        }).eq("id", targetId);
        await logAction("user_suspend", "user", targetId, { reason });
        return json({ ok: true });
      }

      case "user_unsuspend": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        await admin.auth.admin.updateUserById(targetId, { ban_duration: "none" });
        await admin.from("profiles").update({
          suspended_at: null, suspended_by: null, suspended_reason: null,
        }).eq("id", targetId);
        await logAction("user_unsuspend", "user", targetId);
        return json({ ok: true });
      }

      case "user_delete": {
        const targetId = String(payload?.user_id ?? "");
        const reason = String(payload?.reason ?? "").slice(0, 500);
        if (!targetId || targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;
        // Mark tombstone first (profile may cascade-delete depending on FKs)
        await admin.from("profiles").update({ deleted_at: new Date().toISOString() }).eq("id", targetId);
        const { error: dErr } = await admin.auth.admin.deleteUser(targetId);
        if (dErr) return json({ error: dErr.message }, 400);
        await logAction("user_delete", "user", targetId, { reason });
        return json({ ok: true });
      }

      case "user_promote_admin": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        await admin.from("user_roles").upsert(
          { user_id: targetId, role: "admin", granted_by: user.id },
          { onConflict: "user_id,role" },
        );
        await logAction("user_promote_admin", "user", targetId);
        return json({ ok: true });
      }

      case "user_demote_admin": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        await admin.from("user_roles").delete().eq("user_id", targetId).eq("role", "admin");
        await logAction("user_demote_admin", "user", targetId);
        return json({ ok: true });
      }

      case "user_reset_onboarding": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        await admin.from("profiles").update({
          onboarded_at: null, tour_completed_at: null, checklist_dismissed_at: null,
        }).eq("id", targetId);
        await logAction("user_reset_onboarding", "user", targetId);
        return json({ ok: true });
      }

      case "user_send_password_reset": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        const { data: u } = await admin.auth.admin.getUserById(targetId);
        const email = u?.user?.email;
        if (!email) return json({ error: "no_email" }, 400);
        // Generate recovery link (admin API)
        const { data: link, error: lErr } = await admin.auth.admin.generateLink({
          type: "recovery", email,
        });
        if (lErr) return json({ error: lErr.message }, 400);
        await logAction("user_send_password_reset", "user", targetId, { email, link_generated: true });
        return json({
          ok: true, sent: false,
          reason: "email_infra_not_configured",
          recovery_link: link?.properties?.action_link ?? null,
          note: "Recovery link generated; copy & share or configure transactional email to auto-send.",
        });
      }

      case "user_export_csv": {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const ids = (list?.users ?? []).map((u) => u.id);
        const { data: profs } = await admin.from("profiles").select("id, display_name, plan, plan_expires_at, plan_source, suspended_at, anonymized_at, deleted_at, created_at").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
        const profMap = new Map<string, any>();
        for (const p of profs ?? []) profMap.set(p.id, p);
        const cols = ["id", "email", "display_name", "plan", "plan_expires_at", "plan_source", "status", "created_at", "last_sign_in_at"];
        const lines = [cols.join(",")];
        for (const u of list?.users ?? []) {
          const p = profMap.get(u.id) ?? {};
          const status = p.deleted_at ? "deleted" : p.suspended_at ? "suspended" : "active";
          lines.push(cols.map((c) => {
            if (c === "email") return csvEscape(u.email);
            if (c === "id") return csvEscape(u.id);
            if (c === "created_at") return csvEscape(u.created_at);
            if (c === "last_sign_in_at") return csvEscape(u.last_sign_in_at);
            if (c === "status") return csvEscape(status);
            return csvEscape(p[c] ?? "");
          }).join(","));
        }
        await logAction("user_export_csv", "user", null, { count: (list?.users ?? []).length });
        return json({ csv: lines.join("\n"), count: lines.length - 1 });
      }

      case "user_export_data": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        const [{ data: u }, { data: profile }, { data: tasks }, { data: notes }, { data: projects }, { data: tags }, { data: categories }, { data: timeEntries }, { data: roles }] = await Promise.all([
          admin.auth.admin.getUserById(targetId),
          admin.from("profiles").select("*").eq("id", targetId).maybeSingle(),
          admin.from("tasks").select("*").eq("user_id", targetId),
          admin.from("notes").select("*").eq("user_id", targetId),
          admin.from("projects").select("*").eq("user_id", targetId),
          admin.from("tags").select("*").eq("user_id", targetId),
          admin.from("categories").select("*").eq("user_id", targetId),
          admin.from("time_entries").select("*").eq("user_id", targetId),
          admin.from("user_roles").select("role").eq("user_id", targetId),
        ]);
        await logAction("user_export_data", "user", targetId, { gdpr: true });
        return json({
          export: {
            generated_at: new Date().toISOString(),
            account: u?.user ? {
              id: u.user.id, email: u.user.email, created_at: u.user.created_at,
              last_sign_in_at: u.user.last_sign_in_at, providers: (u.user.identities ?? []).map((i: any) => i.provider),
            } : null,
            profile, roles: (roles ?? []).map((r) => r.role),
            tasks, notes, projects, tags, categories, time_entries: timeEntries,
          },
        });
      }

      case "user_anonymize": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;
        const anonEmail = `anon+${targetId}@deleted.local`;
        await admin.auth.admin.updateUserById(targetId, { email: anonEmail, user_metadata: {} });
        await admin.from("profiles").update({
          display_name: "Deleted user", avatar_url: null,
          anonymized_at: new Date().toISOString(),
        }).eq("id", targetId);
        await logAction("user_anonymize", "user", targetId);
        return json({ ok: true });
      }

      // ============ IMPERSONATION ============

      case "impersonate_start": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id) return json({ error: "cannot_target_self" }, 400);
        const guard = await guardTargetRole(targetId);
        if (!guard.ok) return guard.err;

        // End any prior active session for this admin
        await admin.from("impersonation_sessions")
          .update({ ended_at: new Date().toISOString() })
          .eq("admin_id", user.id).is("ended_at", null);

        const token = generateOpaqueToken();
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        const { data: sess, error: sErr } = await admin.from("impersonation_sessions")
          .insert({ admin_id: user.id, target_user_id: targetId, token, expires_at: expiresAt, ip, user_agent: ua })
          .select("id, expires_at, target_user_id").single();
        if (sErr) return json({ error: sErr.message }, 400);

        // Notify the user
        const { data: actor } = await admin.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
        await admin.from("user_notifications").insert({
          user_id: targetId,
          kind: "admin_impersonation",
          title: "An admin accessed your account",
          body: `${actor?.display_name ?? "An admin"} accessed your account for support purposes. This session expires in 30 minutes.`,
          metadata: { admin_id: user.id, session_id: sess.id, expires_at: expiresAt },
        });

        await logAction("impersonate_start", "user", targetId, { session_id: sess.id, expires_at: expiresAt });
        return json({ ok: true, session: sess });
      }

      case "impersonate_end": {
        await admin.from("impersonation_sessions")
          .update({ ended_at: new Date().toISOString() })
          .eq("admin_id", user.id).is("ended_at", null);
        await logAction("impersonate_end", "user", null);
        return json({ ok: true });
      }

      case "impersonate_active": {
        const { data: sess } = await admin.from("impersonation_sessions")
          .select("id, target_user_id, expires_at, started_at")
          .eq("admin_id", user.id).is("ended_at", null)
          .order("started_at", { ascending: false }).limit(1).maybeSingle();
        if (!sess || new Date(sess.expires_at).getTime() <= Date.now()) return json({ session: null });
        const { data: target } = await admin.from("profiles").select("id, display_name, avatar_url").eq("id", sess.target_user_id).maybeSingle();
        const { data: tu } = await admin.auth.admin.getUserById(sess.target_user_id);
        return json({ session: { ...sess, target: { ...target, email: tu?.user?.email ?? null } } });
      }

      // ============ Legacy role mgmt (kept) ============

      case "grant_role": {
        const targetId = String(payload?.user_id ?? "");
        const role = String(payload?.role ?? "");
        if (!targetId || !["user", "admin", "super_admin"].includes(role)) return json({ error: "invalid_input" }, 400);
        if (role !== "user") {
          await admin.from("user_roles").upsert(
            { user_id: targetId, role, granted_by: user.id },
            { onConflict: "user_id,role" },
          );
        }
        await logAction("grant_role", "user", targetId, { role });
        return json({ ok: true });
      }

      case "revoke_role": {
        const targetId = String(payload?.user_id ?? "");
        const role = String(payload?.role ?? "");
        if (!targetId || !["admin", "super_admin"].includes(role)) return json({ error: "invalid_input" }, 400);
        if (targetId === user.id && role === "super_admin") {
          const { count } = await admin.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "super_admin");
          if ((count ?? 0) <= 1) return json({ error: "last_super_admin" }, 400);
        }
        await admin.from("user_roles").delete().eq("user_id", targetId).eq("role", role);
        await logAction("revoke_role", "user", targetId, { role });
        return json({ ok: true });
      }

      case "delete_user": {
        const targetId = String(payload?.user_id ?? "");
        if (!targetId || targetId === user.id) return json({ error: "invalid_input" }, 400);
        const { error: dErr } = await admin.auth.admin.deleteUser(targetId);
        if (dErr) return json({ error: dErr.message }, 400);
        await logAction("delete_user", "user", targetId);
        return json({ ok: true });
      }

      // ============ PRO KEYS ============

      case "list_pro_keys": {
        const status = String(payload?.status ?? "all");
        const planType = String(payload?.plan_type ?? "all");
        const search = String(payload?.search ?? "").trim().toUpperCase();

        let query = admin.from("pro_keys").select("*, redemptions:pro_key_redemptions(id, user_id, redeemed_at, reverted_at)")
          .order("created_at", { ascending: false })
          .limit(500);

        if (planType !== "all" && VALID_PLAN_TYPES.has(planType)) query = query.eq("plan_type", planType);
        if (search) query = query.or(`code.ilike.%${search}%,label.ilike.%${search}%`);

        const { data, error: lErr } = await query;
        if (lErr) return json({ error: lErr.message }, 400);

        const now = Date.now();
        const enriched = (data ?? []).map((k: any) => {
          const activeRedemptions = (k.redemptions ?? []).filter((r: any) => !r.reverted_at);
          let computed: string;
          if (k.is_revoked) computed = "revoked";
          else if (k.expires_at && new Date(k.expires_at).getTime() < now) computed = "expired";
          else if (k.current_uses >= k.max_uses) computed = "redeemed";
          else computed = "active";
          return { ...k, computed_status: computed, active_redemptions: activeRedemptions };
        });

        const filtered = status === "all" ? enriched : enriched.filter((k: any) => k.computed_status === status);
        return json({ keys: filtered });
      }

      case "pro_key_generate": {
        const quantity = Math.max(1, Math.min(1000, Number(payload?.quantity ?? 1)));
        const planType = String(payload?.plan_type ?? "");
        if (!VALID_PLAN_TYPES.has(planType)) return json({ error: "invalid_plan_type" }, 400);
        const planDurationDays = payload?.plan_duration_days != null ? Number(payload.plan_duration_days) : null;
        const expiresAt = payload?.expires_at ? new Date(payload.expires_at).toISOString() : null;
        const maxUses = Math.max(1, Math.min(10000, Number(payload?.max_uses ?? 1)));
        const label = String(payload?.label ?? "").slice(0, 200) || null;
        const notes = String(payload?.notes ?? "").slice(0, 2000) || null;

        const rows = [] as any[];
        for (let i = 0; i < quantity; i++) {
          rows.push({
            code: generateKeyCode(), plan_type: planType, plan_duration_days: planDurationDays,
            expires_at: expiresAt, max_uses: maxUses, label, notes, created_by: user.id,
          });
        }

        const { data: inserted, error: insErr } = await admin.from("pro_keys").insert(rows).select("*");
        if (insErr) return json({ error: insErr.message }, 400);
        await logAction("pro_key_generate", "pro_key", null, { quantity, plan_type: planType, max_uses: maxUses, label });
        return json({ keys: inserted ?? [] });
      }

      case "pro_key_reveal": {
        const keyId = String(payload?.key_id ?? "");
        if (!keyId) return json({ error: "invalid_input" }, 400);
        const { data: key } = await admin.from("pro_keys").select("id, code, label").eq("id", keyId).maybeSingle();
        if (!key) return json({ error: "not_found" }, 404);
        await logAction("pro_key_reveal", "pro_key", keyId, { label: key.label });
        return json({ code: key.code });
      }

      case "pro_key_revoke": {
        const keyId = String(payload?.key_id ?? "");
        if (!keyId) return json({ error: "invalid_input" }, 400);
        const nowIso = new Date().toISOString();

        const { data: key } = await admin.from("pro_keys").select("id").eq("id", keyId).maybeSingle();
        if (!key) return json({ error: "not_found" }, 404);

        await admin.from("pro_keys").update({
          is_revoked: true, revoked_at: nowIso, revoked_by: user.id,
        }).eq("id", keyId);

        const { data: redemptions } = await admin.from("pro_key_redemptions")
          .select("id, user_id").eq("pro_key_id", keyId).is("reverted_at", null);

        for (const r of redemptions ?? []) {
          await admin.from("pro_key_redemptions").update({ reverted_at: nowIso }).eq("id", r.id);
          const { data: prof } = await admin.from("profiles").select("plan, plan_source").eq("id", r.user_id).maybeSingle();
          if (prof?.plan_source === "pro_key") {
            await admin.from("profiles").update({
              plan: "free", plan_expires_at: null, plan_source: null,
            }).eq("id", r.user_id);
          }
        }
        await logAction("pro_key_revoke", "pro_key", keyId, { reverted_count: redemptions?.length ?? 0 });
        return json({ ok: true, reverted_count: redemptions?.length ?? 0 });
      }

      case "pro_key_unrevoke": {
        const keyId = String(payload?.key_id ?? "");
        if (!keyId) return json({ error: "invalid_input" }, 400);
        const { data: key } = await admin.from("pro_keys").select("id, revoked_at, is_revoked").eq("id", keyId).maybeSingle();
        if (!key || !key.is_revoked || !key.revoked_at) return json({ error: "not_revoked" }, 400);
        const sevenDays = 7 * 24 * 60 * 60 * 1000;
        if (Date.now() - new Date(key.revoked_at).getTime() > sevenDays) return json({ error: "window_expired" }, 400);
        await admin.from("pro_keys").update({ is_revoked: false, revoked_at: null, revoked_by: null }).eq("id", keyId);
        await logAction("pro_key_unrevoke", "pro_key", keyId);
        return json({ ok: true });
      }

      case "pro_key_extend": {
        const keyId = String(payload?.key_id ?? "");
        const expiresAt = payload?.expires_at ? new Date(payload.expires_at).toISOString() : null;
        if (!keyId) return json({ error: "invalid_input" }, 400);
        await admin.from("pro_keys").update({ expires_at: expiresAt }).eq("id", keyId);
        await logAction("pro_key_extend", "pro_key", keyId, { expires_at: expiresAt });
        return json({ ok: true });
      }

      case "pro_key_update_notes": {
        const keyId = String(payload?.key_id ?? "");
        const notes = String(payload?.notes ?? "").slice(0, 2000);
        if (!keyId) return json({ error: "invalid_input" }, 400);
        await admin.from("pro_keys").update({ notes }).eq("id", keyId);
        await logAction("pro_key_update_notes", "pro_key", keyId);
        return json({ ok: true });
      }

      case "pro_key_send_email": {
        const keyId = String(payload?.key_id ?? "");
        const to = String(payload?.to ?? "").trim().toLowerCase();
        const customMessage = typeof payload?.message === "string" ? payload.message.slice(0, 2000) : "";
        if (!keyId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ error: "invalid_input" }, 400);
        const { data: key } = await admin
          .from("pro_keys")
          .select("code, plan_type, label, expires_at")
          .eq("id", keyId)
          .maybeSingle();
        if (!key) return json({ error: "not_found" }, 404);

        // Build redeem link from request origin
        const origin = req.headers.get("origin") || req.headers.get("referer") || "";
        const appOrigin = origin ? origin.replace(/\/$/, "").replace(/\/admin.*$/, "") : "";
        const redeemUrl = appOrigin ? `${appOrigin}/redeem?code=${encodeURIComponent(key.code)}` : `/redeem?code=${encodeURIComponent(key.code)}`;

        const planLabel = String(key.plan_type).replace("_", " · ").replace(/\b\w/g, (c) => c.toUpperCase());
        const expiresLine = key.expires_at
          ? `<p style="color:#64748b;font-size:13px;margin:0 0 8px">This key expires on <strong>${new Date(key.expires_at).toISOString().slice(0, 10)}</strong>.</p>`
          : "";
        const intro = customMessage
          ? `<p style="margin:0 0 16px;white-space:pre-wrap">${customMessage.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c] as string))}</p>`
          : `<p style="margin:0 0 16px">You've been granted access to Sotas <strong>${planLabel}</strong>. Redeem the key below to activate your account.</p>`;

        const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px">
    <h1 style="margin:0 0 16px;font-size:18px">Your Sotas Pro key</h1>
    ${intro}
    <div style="background:#0F1B3D;color:#fff;border-radius:8px;padding:16px;text-align:center;font-family:'Geist Mono',ui-monospace,monospace;letter-spacing:2px;font-size:16px;margin:0 0 16px">
      ${key.code}
    </div>
    ${expiresLine}
    <p style="margin:24px 0 0;text-align:center">
      <a href="${redeemUrl}" style="display:inline-block;background:#0F1B3D;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600">
        Activate now
      </a>
    </p>
    <p style="color:#94a3b8;font-size:12px;margin:24px 0 0;text-align:center">
      Or paste the key at <a href="${redeemUrl.split("?")[0]}" style="color:#94a3b8">${redeemUrl.split("?")[0]}</a>
    </p>
  </div>
</body></html>`;

        const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
        const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
        if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
          await logAction("pro_key_send_email", "pro_key", keyId, { to, code: key.code, sent: false });
          return json({
            ok: true,
            sent: false,
            reason: "email_infra_not_configured",
            note: "Connect Resend (RESEND_API_KEY + LOVABLE_API_KEY) to enable delivery. Key copied to admin log.",
          });
        }

        try {
          const resp = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${LOVABLE_API_KEY}`,
              "X-Connection-Api-Key": RESEND_API_KEY,
            },
            body: JSON.stringify({
              from: "Sotas <onboarding@resend.dev>",
              to: [to],
              subject: `Your Sotas Pro key — ${planLabel}`,
              html,
            }),
          });
          const result = await resp.json().catch(() => ({}));
          if (!resp.ok) {
            await logAction("pro_key_send_email", "pro_key", keyId, { to, code: key.code, sent: false, error: result });
            return json({ ok: false, sent: false, error: "resend_error", details: result }, 502);
          }
          await logAction("pro_key_send_email", "pro_key", keyId, { to, code: key.code, sent: true, message_id: result?.id });
          return json({ ok: true, sent: true, message_id: result?.id ?? null });
        } catch (e) {
          await logAction("pro_key_send_email", "pro_key", keyId, { to, code: key.code, sent: false, error: String(e) });
          return json({ ok: false, sent: false, error: "network_error" }, 502);
        }
      }

      // ============ DASHBOARD ============

      case "stats": {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const [
          { count: userCount },
          { count: taskCount },
          { count: teamCount },
          { count: adminCount },
          { count: keysTotal },
          { count: keysWeek },
          { count: redeemedTotal },
          { count: redeemedWeek },
          { count: proUsers },
        ] = await Promise.all([
          admin.from("profiles").select("id", { count: "exact", head: true }),
          admin.from("tasks").select("id", { count: "exact", head: true }),
          admin.from("teams").select("id", { count: "exact", head: true }),
          admin.from("user_roles").select("id", { count: "exact", head: true }).in("role", ["admin", "super_admin"]),
          admin.from("pro_keys").select("id", { count: "exact", head: true }),
          admin.from("pro_keys").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
          admin.from("pro_key_redemptions").select("id", { count: "exact", head: true }).is("reverted_at", null),
          admin.from("pro_key_redemptions").select("id", { count: "exact", head: true }).gte("redeemed_at", sevenDaysAgo).is("reverted_at", null),
          admin.from("profiles").select("id", { count: "exact", head: true }).neq("plan", "free"),
        ]);
        const redemptionRate = keysTotal && keysTotal > 0
          ? Math.round(((redeemedTotal ?? 0) / keysTotal) * 100) : 0;
        return json({
          users: userCount, tasks: taskCount, teams: teamCount, admins: adminCount,
          keys_total: keysTotal, keys_week: keysWeek,
          redeemed_total: redeemedTotal, redeemed_week: redeemedWeek,
          pro_users: proUsers, redemption_rate: redemptionRate,
        });
      }

      case "list_logs": {
        const { data } = await admin.from("admin_logs").select("*").order("created_at", { ascending: false }).limit(200);
        return json({ logs: data ?? [] });
      }

      default:
        return json({ error: "unknown_action" }, 400);
    }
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
