import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const KEY = "sotas_onboarding_done";

/**
 * First-run onboarding modal.
 * Shows once after sign-in until the user finishes (Connect or Skip).
 * Persisted in localStorage so it never blocks subsequent sessions.
 */
export function OnboardingDialog({ userId }: { userId: string | null | undefined }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;
    try {
      const done = localStorage.getItem(KEY) === "1";
      if (!done) {
        // Defer so the layout mounts first
        const t = setTimeout(() => setOpen(true), 400);
        return () => clearTimeout(t);
      }
    } catch {
      /* ignore */
    }
  }, [userId]);

  const finish = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ }
    setOpen(false);
  };

  const onConnect = () => {
    finish();
    navigate("/connections");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) finish(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto h-12 w-12 rounded-2xl bg-primary-soft/60 text-primary flex items-center justify-center mb-2">
            <Calendar className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <DialogTitle className="text-center text-lg">Connect your calendar</DialogTitle>
          <DialogDescription className="text-center">
            See your meetings next to your tasks and plan your day with drag-and-drop.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2 text-sm text-muted-foreground my-2">
          <li className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            Google Calendar for Personal, Outlook/Teams for Work.
          </li>
          <li className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            Read-only — your events stay in their source calendar.
          </li>
        </ul>

        <DialogFooter className="sm:justify-between gap-2">
          <Button variant="ghost" onClick={finish} className="sm:w-auto">
            Maybe later
          </Button>
          <Button onClick={onConnect} className="sm:w-auto">
            Connect calendar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
