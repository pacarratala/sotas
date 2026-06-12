import { useEffect, useState } from "react";

const KEY = "sotas_impersonation";

export interface ImpersonationState {
  id: string;
  target_user_id: string;
  target_email: string;
  target_name: string;
  expires_at: string;
}

function read(): ImpersonationState | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as ImpersonationState;
    if (new Date(s.expires_at).getTime() <= Date.now()) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return s;
  } catch { return null; }
}

export function startImpersonation(s: ImpersonationState) {
  sessionStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new CustomEvent("sotas:impersonation-changed"));
}

export function endImpersonation() {
  sessionStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent("sotas:impersonation-changed"));
}

export function isImpersonating(): boolean {
  return read() !== null;
}

export function useImpersonation(): ImpersonationState | null {
  const [state, setState] = useState<ImpersonationState | null>(read());
  useEffect(() => {
    const refresh = () => setState(read());
    window.addEventListener("sotas:impersonation-changed", refresh);
    const interval = setInterval(refresh, 15000); // expire check
    return () => {
      window.removeEventListener("sotas:impersonation-changed", refresh);
      clearInterval(interval);
    };
  }, []);
  return state;
}
