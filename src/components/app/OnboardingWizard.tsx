import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Calendar, Briefcase, Rocket, ChevronRight, Check } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useOnboardingProfile } from "@/hooks/useOnboardingProfile";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const ROLES = ["Freelance", "Founder", "PM", "Designer", "Developer", "Other"] as const;
type Role = (typeof ROLES)[number];

const PROJECT_SUGGESTIONS: Record<Role, string[]> = {
  Freelance: ["Client work", "Side project", "Admin"],
  Founder: ["Product launch", "Fundraising", "Hiring"],
  PM: ["Product launch", "Sprint planning", "Roadmap"],
  Designer: ["Design system", "Client mockups", "Portfolio"],
  Developer: ["Refactor sprint", "Bug bash", "Side project"],
  Other: ["Personal goals", "Work projects", "Side project"],
};

const TASK_SUGGESTIONS: Record<Role, string[]> = {
  Freelance: ["Send invoice to client", "Reply to project brief", "Schedule discovery call"],
  Founder: ["Draft investor update", "Review weekly metrics", "Interview a candidate"],
  PM: ["Write user story for sprint", "Review designs with team", "Prep stakeholder demo"],
  Designer: ["Review competitor inspiration", "Iterate on hero section", "Export final assets"],
  Developer: ["Fix top bug from inbox", "Review pending PR", "Write tests for new endpoint"],
  Other: ["Buy groceries tomorrow", "Reply to important email", "Plan tomorrow's priorities"],
};

interface Props {
  open: boolean;
  onClose: () => void;
}

export function OnboardingWizard({ open, onClose }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { update } = useOnboardingProfile();
  const { createProject } = useProjects(user?.id ?? null);
  const { createTask } = useTasks(user?.id ?? null);

  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [projectName, setProjectName] = useState("");
  const [tasks, setTasks] = useState<string[]>(["", "", ""]);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Pre-fill task examples when role changes
  useEffect(() => {
    if (role && TASK_SUGGESTIONS[role]) {
      setTasks([...TASK_SUGGESTIONS[role]]);
    }
  }, [role]);

  const total = 4;
  const progress = ((step + 1) / total) * 100;

  const finishOnboarding = async () => {
    await update({ onboarded_at: new Date().toISOString(), display_name: firstName || null });
    try { localStorage.setItem("sotas_tour_pending", "1"); } catch { /* ignore */ }
    onClose();
    toast.success(`Welcome aboard${firstName ? `, ${firstName}` : ""}!`);
  };

  const next = () => setStep((s) => Math.min(s + 1, total - 1));
  const skipAll = async () => {
    await finishOnboarding();
  };

  const handleStep1 = async () => {
    next();
  };

  const handleStep2 = async () => {
    if (!projectName.trim()) {
      next();
      return;
    }
    setBusy(true);
    const { data, error } = await createProject(projectName.trim(), "#5A8CB9", "project", null, "personal");
    setBusy(false);
    if (error) {
      toast.error("Couldn't create the project, but you can do it later.");
    } else if (data) {
      setCreatedProjectId(data.id);
    }
    next();
  };

  const handleStep3 = async () => {
    const cleaned = tasks.map((t) => t.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      setBusy(true);
      await Promise.all(
        cleaned.map((title) =>
          createTask({
            title,
            bucket: "inbox",
            project_id: createdProjectId,
            workspace: "personal",
          })
        )
      );
      setBusy(false);
    }
    next();
  };

  const handleStep4Connect = async () => {
    await finishOnboarding();
    navigate("/connections");
  };

  const handleStep4Skip = async () => {
    await finishOnboarding();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) skipAll(); }}>
      <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
        {/* Header with progress */}
        <div className="px-6 pt-5 pb-4 border-b">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">{step + 1} / {total}</span>
            </div>
            <button
              onClick={skipAll}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Skip onboarding
            </button>
          </div>
          <Progress value={progress} className="h-1" />
        </div>

        <div className="px-6 py-8 min-h-[360px] flex flex-col">
          {step === 0 && (
            <Step1Welcome
              firstName={firstName}
              setFirstName={setFirstName}
              role={role}
              setRole={setRole}
            />
          )}
          {step === 1 && (
            <Step2Project
              role={role}
              projectName={projectName}
              setProjectName={setProjectName}
            />
          )}
          {step === 2 && (
            <Step3Tasks
              role={role}
              tasks={tasks}
              setTasks={setTasks}
              projectName={projectName}
            />
          )}
          {step === 3 && <Step4Calendar firstName={firstName} />}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t bg-muted/20 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={next}
            disabled={busy || step === total - 1}
            className={cn(step === total - 1 && "invisible")}
          >
            Skip this step
          </Button>
          <div className="flex items-center gap-2">
            {step === 0 && (
              <Button onClick={handleStep1} disabled={busy}>
                Continue <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            )}
            {step === 1 && (
              <Button onClick={handleStep2} disabled={busy}>
                {projectName.trim() ? "Create project" : "Continue"} <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            )}
            {step === 2 && (
              <Button onClick={handleStep3} disabled={busy}>
                {tasks.some((t) => t.trim()) ? "Create tasks" : "Continue"} <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            )}
            {step === 3 && (
              <>
                <Button variant="outline" onClick={handleStep4Skip} disabled={busy}>
                  Skip for now
                </Button>
                <Button onClick={handleStep4Connect} disabled={busy}>
                  <Calendar className="mr-1.5 h-4 w-4" />
                  Connect Google Calendar
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Step1Welcome({
  firstName,
  setFirstName,
  role,
  setRole,
}: {
  firstName: string;
  setFirstName: (v: string) => void;
  role: Role | "";
  setRole: (v: Role) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">Welcome to Sotas!</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Let's set things up in less than a minute.
        </p>
      </div>
      <div className="space-y-3 max-w-sm mx-auto w-full">
        <div>
          <label className="text-[12px] font-medium text-muted-foreground mb-1 block">First name</label>
          <Input
            autoFocus
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Alex"
          />
        </div>
        <div>
          <label className="text-[12px] font-medium text-muted-foreground mb-1 block">What best describes you?</label>
          <Select value={role} onValueChange={(v) => setRole(v as Role)}>
            <SelectTrigger>
              <SelectValue placeholder="Pick a role" />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>{r}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

function Step2Project({
  role,
  projectName,
  setProjectName,
}: {
  role: Role | "";
  projectName: string;
  setProjectName: (v: string) => void;
}) {
  const suggestions = role ? PROJECT_SUGGESTIONS[role] : PROJECT_SUGGESTIONS.Other;
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
          <Briefcase className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">What are you working on right now?</h2>
        <p className="text-sm text-muted-foreground mt-1">Create your first project. You can rename or delete it later.</p>
      </div>
      <div className="max-w-sm mx-auto w-full space-y-3">
        <Input
          autoFocus
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="Project name"
        />
        <div className="flex flex-wrap gap-1.5 justify-center">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setProjectName(s)}
              className="text-[11px] px-2.5 py-1 rounded-full border border-border hover:border-primary/40 hover:bg-primary/5 text-muted-foreground hover:text-foreground transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Step3Tasks({
  role,
  tasks,
  setTasks,
  projectName,
}: {
  role: Role | "";
  tasks: string[];
  setTasks: (v: string[]) => void;
  projectName: string;
}) {
  void role;
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
          <Check className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">Add 3 tasks to get started</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {projectName ? `These will land in "${projectName}".` : "Land in your inbox — you can move them anytime."}
        </p>
      </div>
      <div className="max-w-sm mx-auto w-full space-y-2">
        {tasks.map((t, i) => (
          <Input
            key={i}
            value={t}
            onChange={(e) => {
              const next = [...tasks];
              next[i] = e.target.value;
              setTasks(next);
            }}
            placeholder={`Task ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}

function Step4Calendar({ firstName }: { firstName: string }) {
  void firstName;
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
          <Rocket className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">Connect your calendar to plan smarter</h2>
        <p className="text-sm text-muted-foreground mt-1">
          See your meetings next to your tasks and get AI-planned days that respect your schedule.
        </p>
      </div>
      <ul className="max-w-sm mx-auto w-full space-y-2 text-sm text-muted-foreground">
        <li className="flex items-start gap-2">
          <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          Read-only — your events stay in their source calendar.
        </li>
        <li className="flex items-start gap-2">
          <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          Plan my day automatically avoids your meetings.
        </li>
        <li className="flex items-start gap-2">
          <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          Disconnect anytime from Connections.
        </li>
      </ul>
    </div>
  );
}
