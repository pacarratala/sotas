import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const AI_TIMEOUT_MS = 25000;

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fallbackDailySummary(tasks: any[] = []) {
  const pendingTasks = tasks.filter((task) => !task.completed);
  const focusTask = pendingTasks
    .slice()
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0]?.title;

  return {
    greeting: "AI briefing is temporarily unavailable",
    summary: pendingTasks.length
      ? `You have ${pendingTasks.length} pending task${pendingTasks.length > 1 ? "s" : ""} to move forward today.`
      : "Your task list is clear for today.",
    tips: [
      "Start with the highest-priority task first.",
      "Block a short focus window before checking less urgent items.",
    ],
    focusTask: focusTask ?? null,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Authenticate the caller
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user }, error: authErr } = await supabaseUser.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Per-user rate limit: 60 AI calls / hour. Uses an atomic DB helper
    // (check_and_record_rate_limit) callable only by service_role.
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Pro plan gating — AI features are Pro-only.
    const { data: isPro } = await supabaseAdmin.rpc("is_pro", { _user_id: user.id });
    if (!isPro) {
      return new Response(
        JSON.stringify({ error: "pro_required", message: "AI features require a Pro plan." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const { data: allowed } = await supabaseAdmin.rpc("check_and_record_rate_limit", {
      _user_id: user.id,
      _scope: "task-ai",
      _max: 60,
      _window_seconds: 3600,
    });
    if (allowed === false) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Try again in an hour." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const body = await req.json();
    const { action, tasks, projects, currentDate } = body;

    let systemPrompt = "";
    let userPrompt = "";

    const toolDefs: any[] = [];
    let toolChoice: any = undefined;

    switch (action) {
      case "suggest_bucket": {
        // Suggest which bucket to place a new task in
        const { title, existingTasks } = body;
        systemPrompt = `You are a task planning assistant. Given a task title and the user's current workload, suggest the best bucket (today, next_week, next_month, someday) and optionally a date. Consider urgency from the title and balance the user's load.`;
        userPrompt = `New task: "${title}"\nCurrent date: ${currentDate}\nToday's task count: ${existingTasks?.today ?? 0}\nThis week's task count: ${existingTasks?.thisWeek ?? 0}\n\nSuggest the best bucket and why.`;
        toolDefs.push({
          type: "function",
          function: {
            name: "suggest_bucket",
            description: "Suggest a bucket for the new task",
            parameters: {
              type: "object",
              properties: {
                bucket: { type: "string", enum: ["today", "next_week", "next_month", "someday"] },
                scheduled_date: { type: "string", description: "ISO date yyyy-MM-dd or null" },
                reason: { type: "string", description: "Short explanation in 1 sentence" },
                confidence: { type: "number", description: "0-1 confidence score" },
              },
              required: ["bucket", "reason", "confidence"],
              additionalProperties: false,
            },
          },
        });
        toolChoice = { type: "function", function: { name: "suggest_bucket" } };
        break;
      }

      case "daily_summary": {
        // Generate a daily summary with tips
        systemPrompt = `You are a productivity coach. Generate a concise daily summary and actionable tips. Be encouraging but practical. Answer in the same language as the task titles (usually English or French). Keep it short: max 3 bullet tips.`;
        const taskList = (tasks ?? []).map((t: any) => `- ${t.title} (priority: ${t.priority}, status: ${t.completed ? 'done' : 'pending'}, scheduled: ${t.scheduled_time ?? 'unscheduled'})`).join("\n");
        userPrompt = `Date: ${currentDate}\nTasks for today:\n${taskList}\n\nGive me a quick daily briefing with:\n1. Summary of my day\n2. 2-3 actionable tips to stay productive`;
        toolDefs.push({
          type: "function",
          function: {
            name: "daily_summary",
            description: "Return a daily briefing",
            parameters: {
              type: "object",
              properties: {
                greeting: { type: "string", description: "Short motivational greeting" },
                summary: { type: "string", description: "1-2 sentence summary of the day" },
                tips: { type: "array", items: { type: "string" }, description: "2-3 actionable tips" },
                focusTask: { type: "string", description: "Title of the most important task to focus on, or null" },
              },
              required: ["greeting", "summary", "tips"],
              additionalProperties: false,
            },
          },
        });
        toolChoice = { type: "function", function: { name: "daily_summary" } };
        break;
      }

      case "overdue_suggestions": {
        // Suggest actions for overdue/stale tasks
        systemPrompt = `You are a task management assistant. For each overdue/stale task, suggest one action: reschedule (with new date), split (into subtasks), archive, or keep. Be practical and concise.`;
        const overdueTasks = (tasks ?? []).map((t: any) => `- "${t.title}" (scheduled: ${t.scheduled_date}, priority: ${t.priority}, created: ${t.created_at})`).join("\n");
        userPrompt = `Current date: ${currentDate}\nOverdue/stale tasks:\n${overdueTasks}\n\nFor each task, suggest what to do.`;
        toolDefs.push({
          type: "function",
          function: {
            name: "overdue_suggestions",
            description: "Suggest actions for overdue tasks",
            parameters: {
              type: "object",
              properties: {
                suggestions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      taskTitle: { type: "string" },
                      action: { type: "string", enum: ["reschedule", "split", "archive", "keep"] },
                      newDate: { type: "string", description: "ISO date if reschedule" },
                      reason: { type: "string" },
                    },
                    required: ["taskTitle", "action", "reason"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["suggestions"],
              additionalProperties: false,
            },
          },
        });
        toolChoice = { type: "function", function: { name: "overdue_suggestions" } };
        break;
      }

      case "auto_categorize": {
        // Suggest which project to assign a task to
        const { title: taskTitle, projectList } = body;
        systemPrompt = `You are a task categorization assistant. Given a task title and a list of projects, suggest the best matching project or null if none fits. Base your decision on keyword similarity and common sense.`;
        const projStr = (projectList ?? []).map((p: any) => `- "${p.name}" (id: ${p.id})`).join("\n");
        userPrompt = `Task: "${taskTitle}"\nAvailable projects:\n${projStr}\n\nWhich project fits best?`;
        toolDefs.push({
          type: "function",
          function: {
            name: "auto_categorize",
            description: "Suggest a project for the task",
            parameters: {
              type: "object",
              properties: {
                projectId: { type: "string", description: "Project ID or empty string if none" },
                projectName: { type: "string", description: "Project name for display" },
                confidence: { type: "number", description: "0-1 confidence" },
                reason: { type: "string" },
              },
              required: ["projectId", "confidence", "reason"],
              additionalProperties: false,
            },
          },
        });
        toolChoice = { type: "function", function: { name: "auto_categorize" } };
        break;
      }

      case "plan_my_day": {
        const { busySlots, preferences, candidateTasks } = body;
        const prefs = preferences ?? {
          work_start: "09:00", work_end: "18:00",
          lunch_start: "12:30", lunch_duration_minutes: 60,
          default_focus_minutes: 30, energy_peak: "morning",
        };
        const busyStr = (busySlots ?? []).length
          ? (busySlots as any[]).map((s) => `- ${s.start}–${s.end}${s.title ? ` "${s.title}"` : ""}`).join("\n")
          : "(none)";
        const candStr = (candidateTasks ?? []).map((t: any) =>
          `- id=${t.id} | "${t.title}" | priority=${t.priority} | duration=${t.duration_minutes ?? prefs.default_focus_minutes}min | due=${t.scheduled_date ?? "—"} | status=${t.status ?? "todo"}`
        ).join("\n");

        systemPrompt = `You are a daily planning assistant. Given the user's work hours, busy slots, energy peak and a list of candidate tasks, build an ordered schedule for the day.

Rules (strict):
- Only schedule blocks within work_start–work_end on the given date.
- NEVER overlap busy slots or the lunch break.
- Place HIGH priority tasks (priority>=2) inside the user's energy peak window:
  - morning: work_start → 12:00
  - afternoon: 13:30 → 16:30
  - evening: 16:00 → work_end
- Place LOW priority (priority=0) at the end of the day.
- Use each task's duration_minutes; default to ${prefs.default_focus_minutes} if missing.
- Keep a 5–10 min buffer between blocks.
- Return startTime in "HH:MM" 24h format.
- If a task does not fit, put it in "unscheduled" with a 1-line recommendation.
- Always return a "summary": one short sentence (max 20 words) explaining the overall logic of the plan in plain English, e.g. "I placed high-priority tasks in the morning and grouped quick ones at the end of the day."`;

        userPrompt = `Date: ${currentDate}
Preferences:
- work hours: ${prefs.work_start}–${prefs.work_end}
- lunch: ${prefs.lunch_start} for ${prefs.lunch_duration_minutes}min
- default focus: ${prefs.default_focus_minutes}min
- energy peak: ${prefs.energy_peak}

Busy slots (external calendar + locked tasks):
${busyStr}

Candidate tasks:
${candStr}

Build the schedule.`;

        toolDefs.push({
          type: "function",
          function: {
            name: "plan_my_day",
            description: "Return an ordered daily schedule",
            parameters: {
              type: "object",
              properties: {
                summary: { type: "string", description: "One short sentence explaining the overall plan logic" },
                scheduled: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      taskId: { type: "string" },
                      startTime: { type: "string", description: "HH:MM 24h" },
                      durationMinutes: { type: "number" },
                      reason: { type: "string", description: "Short rationale, max 1 sentence" },
                    },
                    required: ["taskId", "startTime", "durationMinutes", "reason"],
                    additionalProperties: false,
                  },
                },
                unscheduled: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      taskId: { type: "string" },
                      recommendation: { type: "string" },
                    },
                    required: ["taskId", "recommendation"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["summary", "scheduled", "unscheduled"],
              additionalProperties: false,
            },
          },
        });
        toolChoice = { type: "function", function: { name: "plan_my_day" } };
        break;
      }

      default:
        return new Response(JSON.stringify({ error: "Unknown action" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }

    const aiBody: any = {
      model: action === "plan_my_day" ? "google/gemini-2.5-flash" : "google/gemini-2.5-flash-lite",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    };

    if (toolDefs.length > 0) {
      aiBody.tools = toolDefs;
      aiBody.tool_choice = toolChoice;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    let response: Response;
    let responseText = "";
    try {
      response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(aiBody),
        signal: controller.signal,
      });
      responseText = await response.text();
    } catch (fetchErr: any) {
      if (fetchErr.name === "AbortError") {
        if (action === "daily_summary") {
          return jsonResponse({ action, result: fallbackDailySummary(tasks) });
        }
        return jsonResponse({ error: "AI request timed out. Please try again." }, 504);
      }
      throw fetchErr;
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      if (response.status === 429) {
        return jsonResponse({ error: "Rate limited. Please try again later." }, 429);
      }
      if (response.status === 402) {
        return jsonResponse({ error: "Credits exhausted. Please add funds." }, 402);
      }
      console.error("AI gateway error:", response.status, responseText);
      if (action === "daily_summary") {
        return jsonResponse({ action, result: fallbackDailySummary(tasks) });
      }
      return jsonResponse({ error: "AI service error" }, 500);
    }

    let aiData: any;
    try {
      aiData = JSON.parse(responseText);
    } catch (parseErr) {
      console.error("AI gateway invalid JSON:", parseErr, responseText);
      if (action === "daily_summary") {
        return jsonResponse({ action, result: fallbackDailySummary(tasks) });
      }
      return jsonResponse({ error: "AI service returned an invalid response" }, 502);
    }
    const choice = aiData.choices?.[0];

    let result: any = null;
    if (choice?.message?.tool_calls?.length) {
      const toolCall = choice.message.tool_calls[0];
      try {
        result = JSON.parse(toolCall.function.arguments);
      } catch {
        result = { error: "Failed to parse AI response" };
      }
    } else if (choice?.message?.content) {
      result = { text: choice.message.content };
    }

    return new Response(JSON.stringify({ action, result }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("task-ai error:", e);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
