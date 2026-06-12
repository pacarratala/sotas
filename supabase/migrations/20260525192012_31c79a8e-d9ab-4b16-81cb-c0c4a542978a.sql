CREATE TABLE IF NOT EXISTS public.demo_seed_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS demo_seed_attempts_ip_created_idx ON public.demo_seed_attempts (ip, created_at DESC);
CREATE INDEX IF NOT EXISTS demo_seed_attempts_created_idx ON public.demo_seed_attempts (created_at DESC);
ALTER TABLE public.demo_seed_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "demo_seed_attempts_no_api" ON public.demo_seed_attempts
  AS PERMISSIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);