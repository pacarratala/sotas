-- 1) Enum + user_roles table (replaces profiles.role as source of truth)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('user', 'admin', 'super_admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  granted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- has_role: SECURITY DEFINER prevents RLS recursion + privilege checks
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

-- Any admin or super_admin
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'super_admin')
  );
$$;

-- RLS: users see only their own roles; only super_admin can mutate
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

CREATE POLICY "user_roles_insert_super_admin" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "user_roles_update_super_admin" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "user_roles_delete_super_admin" ON public.user_roles
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));


-- 2) admin_sessions: elevated 30-min sessions, server-issued, server-verified
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  ip text,
  user_agent text,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON public.admin_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON public.admin_sessions(token);

ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
-- Read-only to the owner; mutations only via edge functions (service role bypasses RLS).
CREATE POLICY "admin_sessions_select_own" ON public.admin_sessions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Validation trigger: enforce non-empty expiry > created
CREATE OR REPLACE FUNCTION public.validate_admin_session()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.expires_at <= NEW.created_at THEN
    RAISE EXCEPTION 'admin_sessions.expires_at must be after created_at';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_admin_sessions_validate ON public.admin_sessions;
CREATE TRIGGER trg_admin_sessions_validate
  BEFORE INSERT OR UPDATE ON public.admin_sessions
  FOR EACH ROW EXECUTE FUNCTION public.validate_admin_session();

-- Helper: check a valid (non-revoked, non-expired) admin session exists for a user
CREATE OR REPLACE FUNCTION public.has_active_admin_session(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_sessions
    WHERE user_id = _user_id
      AND revoked_at IS NULL
      AND expires_at > now()
  );
$$;


-- 3) admin_logs: every admin action recorded
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb DEFAULT '{}'::jsonb,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_logs_actor ON public.admin_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON public.admin_logs(created_at DESC);

ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;
-- Admins (any) can read; writes only via edge functions (service role).
CREATE POLICY "admin_logs_select_admin" ON public.admin_logs
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));


-- 4) pro_keys: invite/upgrade codes managed in admin panel
CREATE TABLE IF NOT EXISTS public.pro_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_at timestamptz,
  expires_at timestamptz,
  max_uses integer NOT NULL DEFAULT 1,
  use_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pro_keys_code ON public.pro_keys(code);

ALTER TABLE public.pro_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pro_keys_select_admin" ON public.pro_keys
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
-- All mutations via edge functions (service role bypasses RLS, with role+session verified)


-- 5) Backfill any pre-existing profiles.role into user_roles (best-effort)
INSERT INTO public.user_roles (user_id, role)
SELECT id, CASE
  WHEN role = 'super_admin' THEN 'super_admin'::public.app_role
  WHEN role = 'admin' THEN 'admin'::public.app_role
  ELSE 'user'::public.app_role
END
FROM public.profiles
WHERE role IN ('admin', 'super_admin')
ON CONFLICT (user_id, role) DO NOTHING;
