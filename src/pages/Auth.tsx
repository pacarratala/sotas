import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { usePageMeta } from "@/hooks/usePageMeta";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Eye, EyeOff, Mail, Lock, ArrowRight, Play } from "lucide-react";
import logoUrl from "@/assets/sotas-logo.png";
import { DEFAULT_WORKSPACE_LS_KEY } from "@/hooks/useSettings";

type WorkspaceChoice = "work" | "personal" | "all";

export default function Auth() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [workspaceChoice, setWorkspaceChoice] = useState<WorkspaceChoice>("all");
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  // If user is already authenticated (e.g. returning from Google OAuth), redirect away.
  useEffect(() => {
    if (!authLoading && user) {
      navigate("/inbox", { replace: true });
    }
  }, [authLoading, user, navigate]);


  usePageMeta({
    title: mode === "signin" ? "Sign in to Sotas" : "Create your Sotas account",
    description:
      mode === "signin"
        ? "Sign in to Sotas to plan your day with AI, capture tasks in seconds and keep your calendar, notes and focus timer in one calm workspace."
        : "Create your free Sotas account to plan your day with AI, capture tasks, run a Pomodoro timer and keep notes and calendar in one calm workspace.",
    canonicalPath: "/auth",
  });


  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || trimmedEmail.length > 255) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { emailRedirectTo: window.location.origin + "/inbox" },
        });
        if (error) throw error;
        // Persist the workspace choice so the new account lands on it.
        try {
          localStorage.setItem(DEFAULT_WORKSPACE_LS_KEY, JSON.stringify(workspaceChoice));
          localStorage.setItem("workspace_filter", workspaceChoice);
        } catch { /* noop */ }
        toast.success("Account created — check your email to confirm.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: trimmedEmail, password });
        if (error) throw error;
       navigate("/inbox");
      }
    } catch (err: any) {
      toast.error(err.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result?.error) toast.error(String(result.error));
  };

  const startDemo = async () => {
    setGuestLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("demo-seed");
      if (error) throw error;
      const { email: demoEmail, password: demoPw } = data as { email: string; password: string };
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: demoEmail, password: demoPw });
      if (signInErr) throw signInErr;
      toast.success("Welcome to the demo! Explore all features.");
      navigate("/inbox");
    } catch (err: any) {
      toast.error(err.message ?? "Could not start demo");
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden p-4">
      {/* Midnight brand background accents */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 -left-40 w-[28rem] h-[28rem] rounded-full bg-sotas opacity-20 blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -right-40 w-[28rem] h-[28rem] rounded-full bg-sotas opacity-15 blur-3xl animate-pulse delay-1000" />
      </div>

      <div className="w-full max-w-[380px] space-y-6 relative z-10">
        {/* Card */}
        <div className="bg-card/80 backdrop-blur-sm border border-border/60 rounded-2xl shadow-brand p-6 space-y-5">
          {/* Logo & heading inside card */}
          <div className="flex flex-col items-center gap-3 pb-1">
            <img
              src={logoUrl}
              alt="Logo"
              className="h-14 w-14 object-contain rounded-lg"
            />
            <div className="text-center space-y-1">
              <h1 className="text-xl font-semibold text-foreground tracking-tight">
                {mode === "signin" ? "Welcome back" : "Create your account"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {mode === "signin"
                  ? "Sign in to keep your tasks on track."
                  : "Start organizing your work today."}
              </p>
            </div>
          </div>
          {/* Google */}
          <Button
            type="button"
            variant="outline"
            className="w-full gap-2 h-11 rounded-xl border-border/80 hover:bg-accent/50 transition-all duration-200"
            onClick={signInWithGoogle}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Continue with Google
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border/50" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card/80 px-3 text-muted-foreground">or</span>
            </div>
          </div>

          {/* Email form */}
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs text-muted-foreground">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  maxLength={255}
                  placeholder="you@example.com"
                  className="pl-9 h-11 rounded-xl border-border/60 bg-background/50 focus:bg-background transition-colors"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-xs text-muted-foreground">Password</Label>
                {mode === "signin" && (
                  <Link
                    to="/forgot-password"
                    className="text-xs text-primary/80 hover:text-primary transition-colors"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  placeholder="••••••••"
                  className="pl-9 pr-10 h-11 rounded-xl border-border/60 bg-background/50 focus:bg-background transition-colors"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Start with…</Label>
                <div className="grid grid-cols-3 gap-1.5 bg-muted/40 rounded-xl p-1">
                  {([
                    { v: "work", l: "Work" },
                    { v: "personal", l: "Personal" },
                    { v: "all", l: "Both" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => setWorkspaceChoice(opt.v)}
                      className={
                        "h-9 rounded-lg text-xs font-medium transition-colors " +
                        (workspaceChoice === opt.v
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground")
                      }
                      aria-pressed={workspaceChoice === opt.v}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
              </div>
            )}


            <Button
              type="submit"
              className="btn-sotas w-full gap-2 h-11 rounded-xl font-medium text-white border-0"
              disabled={loading}
            >
              {loading ? (
                <span className="animate-pulse">Please wait…</span>
              ) : (
                <>
                  {mode === "signin" ? "Sign in" : "Create account"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          {/* Toggle mode */}
          <p className="text-center text-sm text-muted-foreground">
            {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="font-medium text-primary hover:text-primary/80 transition-colors"
            >
              {mode === "signin" ? "Sign up" : "Sign in"}
            </button>
          </p>
        </div>

        {/* Guest access */}
        
        <div className="text-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-2 text-muted-foreground hover:text-foreground text-xs"
            onClick={startDemo}
            disabled={guestLoading}
          >
            <Play className="h-3.5 w-3.5" />
            {guestLoading ? "Setting up demo…" : "Try the demo — see it in action"}
          </Button>
        </div>
      </div>
    </main>
  );
}
