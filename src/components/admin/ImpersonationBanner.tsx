import { useImpersonation, endImpersonation } from "@/hooks/useImpersonation";
import { supabase } from "@/integrations/supabase/client";
import { LogOut, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

export function ImpersonationBanner() {
  const session = useImpersonation();
  if (!session) return null;

  const exit = async () => {
    try {
      const adminSessionRaw = sessionStorage.getItem("sotas_admin_session");
      const adminSession = adminSessionRaw ? JSON.parse(adminSessionRaw) : null;
      await supabase.functions.invoke("admin-action", {
        body: { action: "impersonate_end", session_token: adminSession?.token },
      });
    } catch (e) { /* still clear locally */ }
    endImpersonation();
    toast.success("Impersonation ended");
    window.location.href = "/admin/users";
  };

  const minutesLeft = Math.max(0, Math.floor((new Date(session.expires_at).getTime() - Date.now()) / 60000));

  return (
    <div className="fixed top-0 inset-x-0 z-[100] bg-red-600 text-white text-sm flex items-center justify-center gap-3 px-4 py-2 shadow-md">
      <ShieldAlert className="h-4 w-4" />
      <span>
        Impersonating <strong className="font-mono">{session.target_email || session.target_name}</strong> · {minutesLeft}m left
      </span>
      <button onClick={exit} className="ml-2 inline-flex items-center gap-1 bg-white/20 hover:bg-white/30 rounded px-2 py-0.5 text-[12px]">
        <LogOut className="h-3 w-3" /> Exit impersonation
      </button>
    </div>
  );
}
