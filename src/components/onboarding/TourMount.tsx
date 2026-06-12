import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOnboardingProfile } from "@/hooks/useOnboardingProfile";
import { applyTemplate } from "@/lib/template-application";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  3-step value tour. State lives on the user profile so it survives  */
/*  page reloads and tab closes.                                       */
/* ------------------------------------------------------------------ */

type StepNum = 1 | 2 | 3;

interface Ctx {
  step: StepNum;
  active: boolean;
  demoClientId: string | null;
}

const SEO_TEMPLATE_NAME = "SEO Onboarding";

export function TourMount() {
  const { user } = useAuth();
  const { profile, loading, update } = useOnboardingProfile();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [active, setActive] = useState(false);
  const [step, setStep] = useState<StepNum>(1);
  const [demoClientId, setDemoClientId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dimmed, setDimmed] = useState(false);

  // Auto-start: once profile is loaded and tour isn't completed, kick it off.
  const startedRef = useRef(false);
  useEffect(() => {
    if (loading || !profile || startedRef.current) return;
    if (profile.onboarding_tour_completed) return;
    startedRef.current = true;
    const initialStep = Math.min(3, Math.max(1, (profile.onboarding_tour_current_step || 1) as number)) as StepNum;
    // Listen for replay events too
    const t = setTimeout(() => {
      setStep(initialStep);
      setActive(true);
      // Navigate to the right page for the initial step
      if (initialStep === 1 && !pathname.startsWith("/templates")) navigate("/templates");
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, profile?.onboarding_tour_completed]);

  // Replay handler — fired from Profile page
  useEffect(() => {
    const onReplay = () => {
      setDemoClientId(null);
      setStep(1);
      setDimmed(false);
      setActive(true);
      update({ onboarding_tour_completed: false, onboarding_tour_current_step: 1 });
      if (!pathname.startsWith("/templates")) navigate("/templates");
    };
    window.addEventListener("sotas:replay-tour", onReplay as EventListener);
    return () => window.removeEventListener("sotas:replay-tour", onReplay as EventListener);
  }, [navigate, pathname, update]);

  const finish = useCallback(async () => {
    setActive(false);
    await update({ onboarding_tour_completed: true, onboarding_tour_current_step: 3 });
  }, [update]);

  const skip = useCallback(async () => {
    setActive(false);
    await update({ onboarding_tour_completed: true });
    toast("Tour skipped — replay it any time from Profile.");
  }, [update]);

  const goStep = useCallback(
    async (s: StepNum) => {
      setStep(s);
      setDimmed(false);
      await update({ onboarding_tour_current_step: s });
    },
    [update]
  );

  /* ------- Step 1 action: apply SEO Onboarding to a fresh demo client ------ */
  const applyDemoTemplate = useCallback(async () => {
    if (!user?.id) return;
    setBusy(true);
    try {
      const { data: tpl, error } = await supabase
        .from("templates")
        .select("id")
        .eq("name", SEO_TEMPLATE_NAME)
        .eq("origin", "builtin")
        .maybeSingle();
      if (error) throw error;
      if (!tpl) throw new Error("SEO Onboarding template not found");
      const res = await applyTemplate(
        tpl.id,
        { kind: "new", name: "Demo Client", color: "#5A8CB9", workspace: "work" },
        new Date()
      );
      // Mark project as demo
      await supabase.from("projects").update({ is_demo: true } as never).eq("id", res.clientId);
      setDemoClientId(res.clientId);
      await goStep(2);
      navigate(`/clients/${res.clientId}`);
      toast.success(`Created Demo Client with ${res.createdTasksCount} tasks.`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not apply template";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }, [user?.id, goStep, navigate]);

  /* ----------------------- Tooltip positioning ----------------------- */
  const selector = useMemo(() => {
    if (!active) return null;
    if (step === 1) return `[data-template-name="${SEO_TEMPLATE_NAME}"]`;
    if (step === 2) return `[data-tour="cockpit-kpis"]`;
    return `[data-tour="start-session"]`;
  }, [active, step]);

  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!selector) {
      setRect(null);
      return;
    }
    let raf = 0;
    const compute = () => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (el) {
        el.classList.add("tour-target");
        setRect(el.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };
    const tick = () => {
      compute();
      raf = window.requestAnimationFrame(tick);
    };
    tick();
    const onScrollResize = () => compute();
    window.addEventListener("scroll", onScrollResize, true);
    window.addEventListener("resize", onScrollResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScrollResize, true);
      window.removeEventListener("resize", onScrollResize);
      const el = document.querySelector(selector) as HTMLElement | null;
      el?.classList.remove("tour-target");
    };
  }, [selector, pathname]);

  // Click outside tooltip / target dims it; click tooltip restores.
  useEffect(() => {
    if (!active) return;
    const onDown = (e: MouseEvent) => {
      const tipEl = document.getElementById("sotas-tour-tip");
      const tgt = selector ? (document.querySelector(selector) as HTMLElement | null) : null;
      const t = e.target as Node;
      if (tipEl?.contains(t)) {
        setDimmed(false);
        return;
      }
      if (tgt?.contains(t)) return;
      setDimmed(true);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [active, selector]);

  if (!active || !profile) return null;

  // Choose tooltip placement
  const tipMaxW = 320;
  let top = 0;
  let left = 0;
  if (rect) {
    if (step === 1) {
      // beside the card to the right (fallback: below)
      left = Math.min(window.innerWidth - tipMaxW - 16, rect.right + 12);
      top = rect.top;
      if (left < 16) {
        left = Math.max(16, rect.left);
        top = rect.bottom + 12;
      }
    } else {
      // below the target
      left = Math.max(16, Math.min(window.innerWidth - tipMaxW - 16, rect.left));
      top = rect.bottom + 12;
    }
  } else {
    left = Math.max(16, window.innerWidth - tipMaxW - 24);
    top = 80;
  }

  const title =
    step === 1 ? "Templates" : step === 2 ? "Client Cockpit" : "Time-tracking & reports";
  const body =
    step === 1
      ? "Templates create entire structured projects in one click. Try the SEO Onboarding template — 12 tasks ready to go."
      : step === 2
      ? "Everything about a client lives here — active tasks, hours tracked, deliverables, recent activity."
      : "Track time on this client and export a professional PDF report when you’re ready to bill.";

  const primaryLabel =
    step === 1 ? "Apply to a demo client" : step === 2 ? "Show me time-tracking" : "Got it";

  const onPrimary = async () => {
    if (step === 1) await applyDemoTemplate();
    else if (step === 2) await goStep(3);
    else await finish();
  };

  // Backdrop with a rectangular cutout around the highlighted target.
  // Implemented as four positioned divs so we don't need SVG masks.
  const backdrop = rect ? (
    <>
      <div style={{ position: "fixed", left: 0, top: 0, right: 0, height: Math.max(0, rect.top - 4), background: "rgba(0,0,0,0.4)", zIndex: 9990, pointerEvents: "none" }} />
      <div style={{ position: "fixed", left: 0, top: rect.bottom + 4, right: 0, bottom: 0, background: "rgba(0,0,0,0.4)", zIndex: 9990, pointerEvents: "none" }} />
      <div style={{ position: "fixed", left: 0, top: Math.max(0, rect.top - 4), width: Math.max(0, rect.left - 4), height: rect.height + 8, background: "rgba(0,0,0,0.4)", zIndex: 9990, pointerEvents: "none" }} />
      <div style={{ position: "fixed", left: rect.right + 4, top: Math.max(0, rect.top - 4), right: 0, height: rect.height + 8, background: "rgba(0,0,0,0.4)", zIndex: 9990, pointerEvents: "none" }} />
    </>
  ) : (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 9990, pointerEvents: "none" }} />
  );

  const tip = (
    <>
      {backdrop}
      {/* Animated halo around target */}
      {rect && (
        <div
          aria-hidden
          style={{
            position: "fixed",
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            zIndex: 9991,
            pointerEvents: "none",
            borderRadius: 10,
            boxShadow: "0 0 0 2px hsl(var(--brand-2) / 0.9), 0 0 0 6px hsl(var(--brand-2) / 0.25), 0 0 30px hsl(var(--brand-2) / 0.4)",
            animation: "tour-pulse 2.2s ease-in-out infinite",
          }}
        />
      )}
      <div
        id="sotas-tour-tip"
        role="dialog"
        aria-label="Onboarding tour"
        onMouseDown={() => setDimmed(false)}
        style={{
          position: "fixed",
          top,
          left,
          width: tipMaxW,
          zIndex: 9999,
          transition: "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease",
          transform: dimmed ? "scale(0.96)" : "scale(1)",
          opacity: dimmed ? 0.55 : 1,
          backgroundColor: "hsl(var(--popover))",
        }}
        className="rounded-2xl border border-border/60 shadow-brand overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300"
      >
        {/* Gradient accent bar */}
        <div className="h-1 w-full bg-sotas" />
        <div className="p-4">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              {/* Step dots */}
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      n === step ? "w-5 bg-sotas" : n < step ? "w-1.5 bg-primary/60" : "w-1.5 bg-muted"
                    )}
                  />
                ))}
              </div>
              <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-mono">
                {step} / 3
              </span>
            </div>
            <button
              onClick={skip}
              className="inline-flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Skip tour"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <h3 className="text-[15px] font-semibold leading-snug text-foreground tracking-tight">{title}</h3>
          <p className="text-[13px] leading-relaxed text-muted-foreground mt-1.5">{body}</p>
          <div className="flex items-center justify-between gap-2 mt-4">
            <button
              onClick={skip}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors font-mono uppercase tracking-wider"
            >
              Skip tour
            </button>
            <Button
              size="sm"
              onClick={onPrimary}
              disabled={busy}
              className="btn-sotas h-8 px-3.5 text-[12px] font-medium text-white border-0"
            >
              {busy ? "Working…" : primaryLabel}
            </Button>
          </div>
        </div>
      </div>
    </>
  );


  return createPortal(tip, document.body);
}

/* ------------------------------------------------------------------ */
/*  Demo client banner — shown only inside a project flagged is_demo.  */
/* ------------------------------------------------------------------ */

export function DemoClientBanner({
  clientId,
  isDemo,
}: {
  clientId: string;
  isDemo: boolean;
}) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(`sotas_demo_banner_dismissed_${clientId}`) === "1"; } catch { return false; }
  });
  const [busy, setBusy] = useState(false);
  if (!isDemo || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(`sotas_demo_banner_dismissed_${clientId}`, "1"); } catch { /* noop */ }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await supabase.from("tasks").delete().eq("project_id", clientId);
      const { data: children } = await supabase.from("projects").select("id").eq("parent_id", clientId);
      const childIds = (children ?? []).map((r) => r.id as string);
      if (childIds.length > 0) {
        await supabase.from("tasks").delete().in("project_id", childIds);
        await supabase.from("projects").delete().in("id", childIds);
      }
      await supabase.from("projects").delete().eq("id", clientId);
      toast.success("Demo client deleted.");
      navigate("/inbox");
    } catch {
      toast.error("Could not delete the demo client.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn(
      "mb-3 flex items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-[13px]"
    )}>
      <span className="text-foreground/80">
        This is a demo client created during onboarding. Delete it when you’re ready.
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={remove}
          disabled={busy}
          className="text-[12px] font-medium text-primary hover:underline disabled:opacity-50"
        >
          {busy ? "Deleting…" : "Delete demo client"}
        </button>
        <button
          aria-label="Dismiss"
          onClick={dismiss}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
