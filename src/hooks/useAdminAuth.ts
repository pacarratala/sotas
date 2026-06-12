import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const SESSION_KEY = "sotas_admin_session";

interface AdminSession {
  token: string;
  expires_at: string;
}

interface AdminState {
  loading: boolean;
  authenticated: boolean;
  isAdmin: boolean | null;
  roles: string[];
  session: AdminSession | null;
}

function readSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AdminSession;
    if (new Date(s.expires_at).getTime() <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

/**
 * Client-side admin auth probe. The server is the source of truth; this hook
 * only renders the right UI gate (404 vs. password modal vs. panel).
 */
export function useAdminAuth() {
  const [state, setState] = useState<AdminState>({
    loading: true, authenticated: false, isAdmin: null, roles: [], session: readSession(),
  });

  const probe = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setState({ loading: false, authenticated: false, isAdmin: null, roles: [], session: null });
      return;
    }
    // Server-side role probe — bypasses any client tampering
    const { data, error } = await supabase.functions.invoke("admin-action", {
      body: { action: "whoami" },
    });
    if (error || !data) {
      setState({ loading: false, authenticated: true, isAdmin: false, roles: [], session: null });
      return;
    }
    const roles: string[] = data.roles ?? [];
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");
    setState({ loading: false, authenticated: true, isAdmin, roles, session: readSession() });
  }, []);

  useEffect(() => { probe(); }, [probe]);

  const elevate = useCallback(async (password: string) => {
    const { data, error } = await supabase.functions.invoke("admin-elevate", { body: { password } });
    if (error) throw new Error(error.message ?? "Elevation failed");
    if (data?.error) throw new Error(data.error);
    const session: AdminSession = { token: data.token, expires_at: data.expires_at };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setState((s) => ({ ...s, session }));
  }, []);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY);
    setState((s) => ({ ...s, session: null }));
  }, []);

  const callAction = useCallback(async <T = any>(action: string, payload?: any, password?: string): Promise<T> => {
    const session = readSession();
    const { data, error } = await supabase.functions.invoke("admin-action", {
      body: { action, payload, session_token: session?.token, password },
    });
    if (error) throw new Error(error.message ?? "Request failed");
    if (data?.error) throw new Error(data.error);
    return data as T;
  }, []);

  return { ...state, probe, elevate, clearSession, callAction };
}
