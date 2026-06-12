-- Profiles: suspension / anonymization / soft delete tracking
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_by uuid,
  ADD COLUMN IF NOT EXISTS suspended_reason text,
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Impersonation sessions
CREATE TABLE IF NOT EXISTS public.impersonation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  ended_at timestamptz,
  ip text,
  user_agent text
);

ALTER TABLE public.impersonation_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "imp_select_admin_or_target"
ON public.impersonation_sessions FOR SELECT TO authenticated
USING (auth.uid() = admin_id OR auth.uid() = target_user_id OR public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_imp_admin_active
  ON public.impersonation_sessions(admin_id) WHERE ended_at IS NULL;

-- User notifications (lightweight, generic)
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "un_select_own"
ON public.user_notifications FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "un_update_own"
ON public.user_notifications FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_un_user_unread
  ON public.user_notifications(user_id, created_at DESC) WHERE read_at IS NULL;