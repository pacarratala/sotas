-- ─────────────────────────────────────────────────────────────────────
-- 1. team_members: drop self-grant owner escalation branch
-- ─────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "tm_insert_owner" ON public.team_members;

CREATE POLICY "tm_insert_owner" ON public.team_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_team_owner(team_id, auth.uid()));
-- Note: bootstrap owner row is created by SECURITY DEFINER trigger
-- add_team_owner_as_member() which bypasses RLS, so no self-grant
-- branch is needed.


-- ─────────────────────────────────────────────────────────────────────
-- 2. team_invitations: lock down SELECT and UPDATE
-- ─────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "inv_select_team_or_token" ON public.team_invitations;
DROP POLICY IF EXISTS "inv_update_owner_or_accept" ON public.team_invitations;

-- Only team members can list invitations; token-based public lookup
-- goes through the SECURITY DEFINER RPC below.
CREATE POLICY "inv_select_team_member" ON public.team_invitations
  FOR SELECT TO authenticated
  USING (public.is_team_member(team_id, auth.uid()));

-- Only team owners can update invitations from the API. Acceptance
-- happens via the SECURITY DEFINER RPC below.
CREATE POLICY "inv_update_owner" ON public.team_invitations
  FOR UPDATE TO authenticated
  USING (public.is_team_owner(team_id, auth.uid()))
  WITH CHECK (public.is_team_owner(team_id, auth.uid()));


-- ─────────────────────────────────────────────────────────────────────
-- 3. Public-safe RPCs for token-based invitation flow
-- ─────────────────────────────────────────────────────────────────────

-- Returns minimal invitation+team info for the /join page. Does NOT
-- return the email address or the raw token.
CREATE OR REPLACE FUNCTION public.get_invitation_by_token(_token text)
RETURNS TABLE (
  invitation_id uuid,
  team_id uuid,
  team_name text,
  team_color text,
  role text,
  expires_at timestamptz,
  accepted_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    i.id,
    i.team_id,
    t.name,
    t.color,
    i.role::text,
    i.expires_at,
    i.accepted_at
  FROM public.team_invitations i
  JOIN public.teams t ON t.id = i.team_id
  WHERE i.token = _token
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_invitation_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation_by_token(text) TO anon, authenticated;


-- Atomically accepts an invitation: validates token, expiry, not
-- already used, creates membership, marks invitation accepted.
CREATE OR REPLACE FUNCTION public.accept_team_invitation(_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _inv public.team_invitations%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO _inv FROM public.team_invitations
  WHERE token = _token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002';
  END IF;
  IF _inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invitation already used' USING ERRCODE = 'P0001';
  END IF;
  IF _inv.expires_at < now() THEN
    RAISE EXCEPTION 'Invitation expired' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.team_members(team_id, user_id, role)
  VALUES (_inv.team_id, _uid, _inv.role)
  ON CONFLICT DO NOTHING;

  UPDATE public.team_invitations
  SET accepted_at = now(), accepted_by = _uid
  WHERE id = _inv.id AND accepted_at IS NULL;

  RETURN _inv.team_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_team_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────
-- 4. admin_sessions & impersonation_sessions: explicit write deny
--    (service_role bypasses RLS; edge functions must use service_role)
-- ─────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "admin_sessions_no_api_writes" ON public.admin_sessions;
CREATE POLICY "admin_sessions_no_api_writes" ON public.admin_sessions
  FOR ALL TO authenticated, anon
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "impersonation_sessions_no_api_writes" ON public.impersonation_sessions;
CREATE POLICY "impersonation_sessions_no_api_writes" ON public.impersonation_sessions
  FOR ALL TO authenticated, anon
  USING (false)
  WITH CHECK (false);
