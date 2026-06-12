
-- Enum for plan types
DO $$ BEGIN
  CREATE TYPE public.pro_plan_type AS ENUM (
    'pro_monthly','pro_annual','pro_lifetime','team_monthly','team_annual'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Drop the old minimal pro_keys table
DROP TABLE IF EXISTS public.pro_keys CASCADE;

CREATE TABLE public.pro_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  plan_type public.pro_plan_type NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  expires_at timestamptz,
  plan_duration_days integer,
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 10000),
  current_uses integer NOT NULL DEFAULT 0 CHECK (current_uses >= 0),
  label text,
  notes text,
  is_revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamptz,
  revoked_by uuid
);

CREATE INDEX pro_keys_code_idx ON public.pro_keys (code);
CREATE INDEX pro_keys_created_at_idx ON public.pro_keys (created_at DESC);
CREATE INDEX pro_keys_plan_type_idx ON public.pro_keys (plan_type);

ALTER TABLE public.pro_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY pro_keys_select_admin ON public.pro_keys
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

-- Redemptions table
CREATE TABLE public.pro_key_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_key_id uuid NOT NULL REFERENCES public.pro_keys(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  reverted_at timestamptz,
  plan_type public.pro_plan_type NOT NULL,
  granted_until timestamptz
);

CREATE INDEX pro_key_redemptions_user_idx ON public.pro_key_redemptions (user_id);
CREATE INDEX pro_key_redemptions_key_idx ON public.pro_key_redemptions (pro_key_id);

ALTER TABLE public.pro_key_redemptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY pkr_select_admin ON public.pro_key_redemptions
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY pkr_select_own ON public.pro_key_redemptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Extend profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS plan_source text;

ALTER TABLE public.profiles ALTER COLUMN plan SET DEFAULT 'free';

-- Update handle_new_user to start new accounts on 'free'
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name, plan)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)), 'free');
  RETURN NEW;
END;
$function$;
