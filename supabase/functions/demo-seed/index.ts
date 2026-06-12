import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const IP_HOURLY_LIMIT = 5;
const GLOBAL_HOURLY_LIMIT = 200;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Public endpoint: provisions an isolated, ephemeral demo account.
    // Each call creates a fresh user — no credentials returned to anyone but the caller.

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ---------- Rate limiting (per-IP + global, last hour) ----------
    const ip =
      req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      "unknown";
    const sinceIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const { count: ipCount } = await admin
      .from("demo_seed_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .gte("created_at", sinceIso);
    if ((ipCount ?? 0) >= IP_HOURLY_LIMIT) {
      return new Response(
        JSON.stringify({ error: "Too many demo accounts created from this network. Try again later." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { count: globalCount } = await admin
      .from("demo_seed_attempts")
      .select("id", { count: "exact", head: true })
      .gte("created_at", sinceIso);
    if ((globalCount ?? 0) >= GLOBAL_HOURLY_LIMIT) {
      return new Response(
        JSON.stringify({ error: "Demo is temporarily unavailable. Please try again later." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    await admin.from("demo_seed_attempts").insert({ ip });

    const uid = crypto.randomUUID();
    const email = `demo-${uid.slice(0, 8)}@plandot.demo`;
    const password = `Demo!${uid.slice(0, 12)}`;

    // Create confirmed demo user
    const { data: userData, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Demo User" },
    });
    if (createErr) throw createErr;
    const userId = userData.user.id;

    // ---------- Categories ----------
    const cats = [
      { name: "Design", color: "#E11D48", user_id: userId, position: 0 },
      { name: "Development", color: "#2563EB", user_id: userId, position: 1 },
      { name: "Marketing", color: "#16A34A", user_id: userId, position: 2 },
      { name: "Research", color: "#D97706", user_id: userId, position: 3 },
    ];
    const { data: catRows } = await admin.from("categories").insert(cats).select("id, name");
    const catMap: Record<string, string> = {};
    catRows?.forEach((c: any) => { catMap[c.name] = c.id; });

    // ---------- Projects & Folders ----------
    const { data: projRows } = await admin.from("projects").insert([
      { name: "Product Launch", color: "#2563EB", workspace: "work", user_id: userId, position: 0 },
      { name: "Personal Goals", color: "#16A34A", workspace: "personal", user_id: userId, position: 1 },
    ]).select("id, name");
    const projMap: Record<string, string> = {};
    projRows?.forEach((p: any) => { projMap[p.name] = p.id; });

    const { data: folderRows } = await admin.from("projects").insert([
      { name: "Sprint 1", color: "#7C3AED", workspace: "work", user_id: userId, position: 0, parent_id: projMap["Product Launch"] },
      { name: "Sprint 2", color: "#0EA5E9", workspace: "work", user_id: userId, position: 1, parent_id: projMap["Product Launch"] },
      { name: "Health", color: "#F97316", workspace: "personal", user_id: userId, position: 0, parent_id: projMap["Personal Goals"] },
      { name: "Learning", color: "#8B5CF6", workspace: "personal", user_id: userId, position: 1, parent_id: projMap["Personal Goals"] },
    ]).select("id, name");
    const folderMap: Record<string, string> = {};
    folderRows?.forEach((f: any) => { folderMap[f.name] = f.id; });

    // ---------- Dates ----------
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const addDays = (n: number) => { const d = new Date(today); d.setDate(d.getDate() + n); return fmt(d); };
    const todayStr = fmt(today);

    // ---------- Tasks ----------
    const tasks = [
      // TODAY — high visibility
      { title: "Review landing page mockups", bucket: "today", status: "in_progress", priority: 2, scheduled_date: todayStr, scheduled_time: "09:00", duration_minutes: 45, workspace: "work", project_id: folderMap["Sprint 1"], category_id: catMap["Design"], description: "Compare v2 and v3 of the landing page. Focus on CTA placement and hero section contrast.", user_id: userId, position: 0 },
      { title: "Fix authentication edge case", bucket: "today", status: "todo", priority: 2, scheduled_date: todayStr, scheduled_time: "10:30", duration_minutes: 60, workspace: "work", project_id: folderMap["Sprint 1"], category_id: catMap["Development"], description: "Users with special chars in email can't reset password. Reproduce and fix.", user_id: userId, position: 1 },
      { title: "30 min morning run", bucket: "today", status: "done", priority: 1, scheduled_date: todayStr, scheduled_time: "07:00", duration_minutes: 30, workspace: "personal", project_id: folderMap["Health"], completed: true, completed_at: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 7, 35).toISOString(), user_id: userId, position: 2 },
      { title: "Write weekly standup notes", bucket: "today", status: "todo", priority: 1, scheduled_date: todayStr, scheduled_time: "14:00", duration_minutes: 15, workspace: "work", project_id: folderMap["Sprint 1"], user_id: userId, position: 3 },
      { title: "Read chapter 5 — System Design", bucket: "today", status: "todo", priority: 0, scheduled_date: todayStr, duration_minutes: 40, workspace: "personal", project_id: folderMap["Learning"], category_id: catMap["Research"], user_id: userId, position: 4 },

      // NEXT WEEK
      { title: "Prepare investor demo", bucket: "next_week", status: "todo", priority: 2, scheduled_date: addDays(3), duration_minutes: 120, workspace: "work", project_id: folderMap["Sprint 2"], category_id: catMap["Marketing"], description: "Slide deck + live demo walkthrough. Include metrics dashboard and Kanban showcase.", user_id: userId, position: 0 },
      { title: "Onboard new team member", bucket: "next_week", status: "todo", priority: 1, scheduled_date: addDays(4), duration_minutes: 90, workspace: "work", project_id: folderMap["Sprint 2"], description: "Set up accounts, share docs, walk through codebase.", user_id: userId, position: 1 },
      { title: "Meal prep for the week", bucket: "next_week", status: "todo", priority: 1, scheduled_date: addDays(5), duration_minutes: 60, workspace: "personal", project_id: folderMap["Health"], user_id: userId, position: 2 },
      { title: "Design email templates", bucket: "next_week", status: "todo", priority: 1, scheduled_date: addDays(2), duration_minutes: 90, workspace: "work", project_id: folderMap["Sprint 2"], category_id: catMap["Design"], user_id: userId, position: 3 },

      // NEXT MONTH
      { title: "Launch blog v2", bucket: "next_month", status: "todo", priority: 1, scheduled_date: addDays(18), duration_minutes: 180, workspace: "work", category_id: catMap["Marketing"], description: "New design, SEO improvements, 3 launch articles ready.", user_id: userId, position: 0 },
      { title: "Complete TypeScript certification", bucket: "next_month", status: "todo", priority: 0, scheduled_date: addDays(25), duration_minutes: 300, workspace: "personal", project_id: folderMap["Learning"], category_id: catMap["Development"], user_id: userId, position: 1 },

      // SOMEDAY
      { title: "Build side project — habit tracker", bucket: "someday", status: "todo", priority: 0, workspace: "personal", category_id: catMap["Development"], description: "React Native + Supabase. Streak system, daily reminders.", user_id: userId, position: 0 },
      { title: "Learn Figma auto-layout", bucket: "someday", status: "todo", priority: 0, workspace: "personal", project_id: folderMap["Learning"], category_id: catMap["Design"], user_id: userId, position: 1 },

      // INBOX — unsorted
      { title: "Reply to client feedback email", bucket: "inbox", status: "todo", priority: 0, workspace: "work", user_id: userId, position: 0 },
      { title: "Book dentist appointment", bucket: "inbox", status: "todo", priority: 0, workspace: "personal", user_id: userId, position: 1 },
      { title: "Research competitor pricing", bucket: "inbox", status: "todo", priority: 0, workspace: "work", category_id: catMap["Research"], user_id: userId, position: 2 },

      // Kanban statuses variety (today bucket for visibility)
      { title: "API rate limiting implementation", bucket: "today", status: "review", priority: 2, scheduled_date: todayStr, duration_minutes: 90, workspace: "work", project_id: folderMap["Sprint 1"], category_id: catMap["Development"], description: "PR #142 ready for review. Added Redis-based token bucket.", user_id: userId, position: 5 },
      { title: "Update privacy policy", bucket: "today", status: "done", priority: 1, scheduled_date: todayStr, duration_minutes: 30, workspace: "work", completed: true, completed_at: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 11, 20).toISOString(), user_id: userId, position: 6 },
    ];

    const { data: taskRows } = await admin.from("tasks").insert(tasks).select("id, title");
    const taskMap: Record<string, string> = {};
    taskRows?.forEach((t: any) => { taskMap[t.title] = t.id; });

    // ---------- Tags ----------
    const { data: tagRows } = await admin.from("tags").insert([
      { name: "urgent", color: "#EF4444", user_id: userId },
      { name: "quick-win", color: "#22C55E", user_id: userId },
      { name: "blocked", color: "#F59E0B", user_id: userId },
    ]).select("id, name");
    const tagMap: Record<string, string> = {};
    tagRows?.forEach((t: any) => { tagMap[t.name] = t.id; });

    // Assign tags
    const taskTagLinks = [
      { task_id: taskMap["Fix authentication edge case"], tag_id: tagMap["urgent"], user_id: userId },
      { task_id: taskMap["Reply to client feedback email"], tag_id: tagMap["urgent"], user_id: userId },
      { task_id: taskMap["Write weekly standup notes"], tag_id: tagMap["quick-win"], user_id: userId },
      { task_id: taskMap["API rate limiting implementation"], tag_id: tagMap["blocked"], user_id: userId },
    ];
    await admin.from("task_tags").insert(taskTagLinks);

    // ---------- Time entries (show timer feature) ----------
    const morningRun = taskMap["30 min morning run"];
    if (morningRun) {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 7, 0);
      const stop = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 7, 32);
      await admin.from("time_entries").insert({
        task_id: morningRun,
        user_id: userId,
        started_at: start.toISOString(),
        stopped_at: stop.toISOString(),
        duration_seconds: 1920,
      });
    }

    const reviewTask = taskMap["Review landing page mockups"];
    if (reviewTask) {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9, 0);
      const stop = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9, 38);
      await admin.from("time_entries").insert({
        task_id: reviewTask,
        user_id: userId,
        started_at: start.toISOString(),
        stopped_at: stop.toISOString(),
        duration_seconds: 2280,
      });
    }

    // ---------- Task comments ----------
    if (taskMap["API rate limiting implementation"]) {
      await admin.from("task_comments").insert([
        { task_id: taskMap["API rate limiting implementation"], user_id: userId, body: "Added Redis token bucket — 100 req/min per user. PR #142 is up." },
        { task_id: taskMap["API rate limiting implementation"], user_id: userId, body: "Waiting for DevOps review on Redis config before merging." },
      ]);
    }

    // ---------- Reminder on a task ----------
    const reminderDate = new Date(today);
    reminderDate.setHours(reminderDate.getHours() + 2);
    if (taskMap["Prepare investor demo"]) {
      await admin.from("tasks").update({ reminder_at: reminderDate.toISOString() }).eq("id", taskMap["Prepare investor demo"]);
    }

    return new Response(JSON.stringify({ email, password }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("demo-seed error:", e);
    return new Response(JSON.stringify({ error: e.message ?? "Failed to create demo" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
