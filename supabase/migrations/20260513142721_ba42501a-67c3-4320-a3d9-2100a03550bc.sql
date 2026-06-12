
CREATE TABLE public.planner_preferences (
  user_id UUID NOT NULL PRIMARY KEY,
  work_start TIME NOT NULL DEFAULT '09:00',
  work_end TIME NOT NULL DEFAULT '18:00',
  lunch_start TIME NOT NULL DEFAULT '12:30',
  lunch_duration_minutes INT NOT NULL DEFAULT 60,
  default_focus_minutes INT NOT NULL DEFAULT 30,
  energy_peak TEXT NOT NULL DEFAULT 'morning' CHECK (energy_peak IN ('morning','afternoon','evening')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.planner_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "planner_prefs_select_own" ON public.planner_preferences
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "planner_prefs_insert_own" ON public.planner_preferences
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "planner_prefs_update_own" ON public.planner_preferences
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER planner_prefs_set_updated_at
  BEFORE UPDATE ON public.planner_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
