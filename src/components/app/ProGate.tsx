import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Sparkles, KeyRound, Lock } from "lucide-react";
import { usePlan } from "@/hooks/usePlan";
import { Button } from "@/components/ui/button";
import { UpgradeModal } from "./UpgradeModal";

/**
 * Whole-page paywall. Wrap a route to gate it behind Pro.
 * Free users see a friendly upsell screen instead of the page content.
 */
export function ProRoute({
  feature,
  description,
  children,
}: {
  feature: string;
  description?: string;
  children: ReactNode;
}) {
  const { isFree, loading } = usePlan();
  if (loading) return null;
  if (!isFree) return <>{children}</>;
  return (
    <div className="min-h-[calc(100vh-3rem)] flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-5">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-primary to-[hsl(210,80%,55%)] flex items-center justify-center shadow-brand">
          <Sparkles className="h-7 w-7 text-primary-foreground" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{feature} is a Pro feature</h1>
          <p className="text-sm text-muted-foreground">
            {description ?? "Upgrade to Sotas Pro to unlock this section along with all advanced features."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button asChild variant="outline" className="gap-2">
            <Link to="/redeem"><KeyRound className="h-4 w-4" />I have a Pro key</Link>
          </Button>
          <Button asChild className="bg-sotas text-primary-foreground gap-2">
            <Link to="/profile"><Sparkles className="h-4 w-4" />See Pro plans</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Hook helper: returns a `gate(label)` function. When the user is Free, it
 * pops the upgrade modal and returns `true` (meaning "intercepted").
 * Caller renders `modal` somewhere in its tree.
 */
export function useProGate() {
  const { isFree } = usePlan();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState<string | undefined>();

  const gate = (featureLabel?: string): boolean => {
    if (!isFree) return false;
    setLabel(featureLabel);
    setOpen(true);
    return true;
  };

  const modal = <UpgradeModal open={open} onOpenChange={setOpen} feature={label} />;
  return { gate, modal, isFree };
}

/** Small "PRO" pill — use next to gated menu items / buttons. */
export function ProBadge({ className }: { className?: string }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-primary/10 text-primary " +
        (className ?? "")
      }
    >
      <Lock className="h-2.5 w-2.5" />
      Pro
    </span>
  );
}
