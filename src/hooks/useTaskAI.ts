import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Task } from "@/hooks/useTasks";
import type { Project } from "@/hooks/useProjects";
import { format } from "date-fns";

interface BucketSuggestion {
  bucket: string;
  scheduled_date?: string;
  reason: string;
  confidence: number;
}

interface DailySummary {
  greeting: string;
  summary: string;
  tips: string[];
  focusTask?: string;
}

interface OverdueSuggestion {
  taskTitle: string;
  action: "reschedule" | "split" | "archive" | "keep";
  newDate?: string;
  reason: string;
}

interface AutoCategorize {
  projectId: string;
  projectName?: string;
  confidence: number;
  reason: string;
}

async function callTaskAI(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("task-ai", { body });
  if (error) throw error;
  return data?.result;
}

export function useTaskAI() {
  const [loading, setLoading] = useState(false);

  const suggestBucket = useCallback(async (title: string, todayCount: number, weekCount: number): Promise<BucketSuggestion | null> => {
    setLoading(true);
    try {
      return await callTaskAI({
        action: "suggest_bucket",
        title,
        currentDate: format(new Date(), "yyyy-MM-dd"),
        existingTasks: { today: todayCount, thisWeek: weekCount },
      });
    } catch (e) {
      console.error("suggestBucket error:", e);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const getDailySummary = useCallback(async (tasks: Task[]): Promise<DailySummary | null> => {
    setLoading(true);
    try {
      return await callTaskAI({
        action: "daily_summary",
        currentDate: format(new Date(), "yyyy-MM-dd"),
        tasks: tasks.map((t) => ({
          title: t.title,
          priority: t.priority,
          completed: t.completed,
          scheduled_time: t.scheduled_time,
          scheduled_date: t.scheduled_date,
        })),
      });
    } catch (e) {
      console.error("getDailySummary error:", e);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const getOverdueSuggestions = useCallback(async (tasks: Task[]): Promise<OverdueSuggestion[] | null> => {
    setLoading(true);
    try {
      const result = await callTaskAI({
        action: "overdue_suggestions",
        currentDate: format(new Date(), "yyyy-MM-dd"),
        tasks: tasks.map((t) => ({
          title: t.title,
          priority: t.priority,
          scheduled_date: t.scheduled_date,
          created_at: t.created_at,
        })),
      });
      return result?.suggestions ?? null;
    } catch (e) {
      console.error("getOverdueSuggestions error:", e);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const autoCategorize = useCallback(async (title: string, projects: Project[]): Promise<AutoCategorize | null> => {
    if (projects.length === 0) return null;
    setLoading(true);
    try {
      return await callTaskAI({
        action: "auto_categorize",
        title,
        currentDate: format(new Date(), "yyyy-MM-dd"),
        projectList: projects.map((p) => ({ id: p.id, name: p.name })),
      });
    } catch (e) {
      console.error("autoCategorize error:", e);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { loading, suggestBucket, getDailySummary, getOverdueSuggestions, autoCategorize };
}
