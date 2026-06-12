import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import NotFound from "@/pages/NotFound";
import { AdminLayout } from "./AdminLayout";
import { AdminElevateGate } from "./AdminElevateGate";

interface Props { children: React.ReactNode }

/**
 * Three-layer gate:
 *  1. Not authenticated → /auth (with return-to)
 *  2. Authenticated but not admin → 404 (intentional: don't reveal the panel)
 *  3. Admin but no elevated session → password re-auth modal
 */
export function ProtectedAdmin({ children }: Props) {
  const location = useLocation();
  const { loading, authenticated, isAdmin, session, elevate } = useAdminAuth();
  const [elevating, setElevating] = useState(false);
  const [elevateErr, setElevateErr] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-950">
        <Loader2 className="h-5 w-5 animate-spin text-neutral-500" />
      </div>
    );
  }
  if (!authenticated) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }
  if (!isAdmin) {
    return <NotFound />;
  }
  if (!session) {
    return (
      <AdminElevateGate
        onSubmit={async (pwd) => {
          setElevateErr(null);
          setElevating(true);
          try { await elevate(pwd); } catch (e) { setElevateErr((e as Error).message); } finally { setElevating(false); }
        }}
        loading={elevating}
        error={elevateErr}
      />
    );
  }
  return <AdminLayout>{children}</AdminLayout>;
}
