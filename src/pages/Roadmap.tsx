import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePageMeta } from "@/hooks/usePageMeta";
import { ArrowLeft, ArrowUp, CheckCircle2, Clock, Sparkles, Send, Loader2 } from "lucide-react";
import sotasLogo from "@/assets/sotas-logo.png";
import { useAuth } from "@/hooks/useAuth";
import { useRoadmap, type RoadmapItem, type RoadmapStatus } from "@/hooks/useRoadmap";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const STATUS_META: Record<
  RoadmapStatus,
  { label: string; icon: typeof Clock; tint: string; dot: string }
> = {
  planned: {
    label: "Planned",
    icon: Sparkles,
    tint: "bg-muted/50 text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  },
  in_progress: {
    label: "In progress",
    icon: Clock,
    tint: "bg-primary/10 text-primary border-primary/30",
    dot: "bg-primary",
  },
  shipped: {
    label: "Shipped",
    icon: CheckCircle2,
    tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    dot: "bg-emerald-500",
  },
};

function ItemCard({
  item,
  onVote,
}: {
  item: RoadmapItem;
  onVote: (i: RoadmapItem) => void;
}) {
  return (
    <article className="group rounded-xl border border-border bg-card p-4 hover:border-primary/40 hover:shadow-md transition-all flex gap-4">
      <button
        onClick={() => onVote(item)}
        className={cn(
          "shrink-0 flex flex-col items-center justify-center w-14 rounded-lg border transition-all py-2",
          item.user_voted
            ? "bg-primary text-white border-primary shadow-sm"
            : "bg-background border-border hover:border-primary hover:text-primary",
        )}
        aria-pressed={item.user_voted}
        aria-label={`Upvote ${item.title}`}
      >
        <ArrowUp className="h-4 w-4" />
        <span className="text-sm font-semibold tabular-nums mt-0.5">{item.vote_count}</span>
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-[15px] font-semibold text-foreground">{item.title}</h3>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
            {item.category}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{item.description}</p>
      </div>
    </article>
  );
}

function Column({
  status,
  items,
  onVote,
}: {
  status: RoadmapStatus;
  items: RoadmapItem[];
  onVote: (i: RoadmapItem) => void;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <section className="flex flex-col gap-3">
      <header
        className={cn(
          "flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold uppercase tracking-wider",
          meta.tint,
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        <span>{meta.label}</span>
        <span className="ml-auto opacity-70 normal-case font-normal">{items.length}</span>
      </header>
      <div className="flex flex-col gap-3">
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground italic px-2">Nothing here yet.</p>
        ) : (
          items.map((i) => <ItemCard key={i.id} item={i} onVote={onVote} />)
        )}
      </div>
    </section>
  );
}

function SuggestionForm({
  onSubmit,
}: {
  onSubmit: (t: string, d: string) => Promise<{ needsAuth: boolean; error?: any }>;
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    const res = await onSubmit(title.trim(), description.trim());
    setBusy(false);
    if (res.needsAuth) {
      toast.info("Sign in to submit a suggestion");
      navigate("/auth");
      return;
    }
    if (res.error) {
      toast.error("Could not send your suggestion");
      return;
    }
    toast.success("Thanks — your suggestion is in our inbox.");
    setTitle("");
    setDescription("");
  };

  return (
    <form
      onSubmit={handle}
      className="rounded-2xl border border-border bg-card p-6 lg:p-7 shadow-sm"
    >
      <h2 className="text-lg font-semibold text-foreground">Suggest a feature</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        We read everything. The most upvoted ideas get shipped first.
      </p>
      <div className="mt-5 space-y-3">
        <input
          type="text"
          required
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short title — e.g. 'Mobile widgets'"
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
        <textarea
          rows={4}
          maxLength={1000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the problem you're trying to solve (optional)"
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none"
        />
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="inline-flex items-center gap-2 bg-primary text-white text-sm font-medium px-4 py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Send suggestion
        </button>
      </div>
    </form>
  );
}

export default function Roadmap() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { grouped, loading, toggleVote, submitSuggestion } = useRoadmap();

  usePageMeta({
    title: "Roadmap — what's next in Sotas",
    description:
      "See what's shipping next in Sotas — vote on upcoming features, share suggestions, and follow the product roadmap for tasks, calendar and AI planning.",
    canonicalPath: "/roadmap",
  });

  const handleVote = async (item: RoadmapItem) => {
    const res = await toggleVote(item);
    if (res.needsAuth) {
      toast.info("Sign in to vote");
      navigate("/auth");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <header className="sticky top-0 z-50 w-full bg-background/85 backdrop-blur border-b border-border/60">
        <nav className="mx-auto max-w-6xl flex items-center justify-between px-5 lg:px-8 h-16">
          <Link to="/" className="flex items-center gap-2">
            <img src={sotasLogo} alt="Sotas" className="h-7 w-7 logo-crisp" />
            <span className="font-semibold text-lg tracking-tight">Sotas</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Back to home
            </Link>
            <Link
              to={user ? "/inbox" : "/auth"}
              className="text-sm font-medium text-white bg-primary hover:opacity-90 px-4 py-2 rounded-lg shadow-sm"
            >
              {user ? "Open Sotas" : "Sign up free"}
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 lg:px-8 py-12 lg:py-16">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-medium tracking-wide">
            <Sparkles className="h-3.5 w-3.5" /> Built in public
          </span>
          <h1 className="mt-5 text-4xl sm:text-5xl font-semibold tracking-tight">
            Roadmap
          </h1>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            Vote on what we ship next. Suggest what's missing. We move what the
            community pulls on.
          </p>
        </div>

        {loading ? (
          <div className="mt-16 flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            <Column status="planned" items={grouped.planned} onVote={handleVote} />
            <Column status="in_progress" items={grouped.in_progress} onVote={handleVote} />
            <Column status="shipped" items={grouped.shipped} onVote={handleVote} />
          </div>
        )}

        <div className="mt-16 grid lg:grid-cols-2 gap-6 lg:gap-8 items-start">
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-6 lg:p-7">
            <h2 className="text-lg font-semibold text-foreground">How it works</h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground leading-relaxed">
              <li>
                <span className="font-medium text-foreground">1. Vote.</span> One click on the
                arrow. Most-voted ideas climb the column.
              </li>
              <li>
                <span className="font-medium text-foreground">2. Suggest.</span> Don't see it?
                Drop it in the form. We read every entry.
              </li>
              <li>
                <span className="font-medium text-foreground">3. Track.</span> When something
                ships, it lands in the Shipped column with a changelog note.
              </li>
            </ul>
            {!user && (
              <Link
                to="/auth"
                className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
              >
                Create a free account to vote →
              </Link>
            )}
          </div>
          <SuggestionForm onSubmit={submitSuggestion} />
        </div>
      </main>

      <footer className="bg-background border-t border-border">
        <div className="mx-auto max-w-6xl px-5 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <img src={sotasLogo} alt="Sotas" className="h-6 w-6 logo-crisp" />
            <span className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} Sotas. Master your time.
            </span>
          </div>
          <div className="flex items-center gap-5 text-xs text-muted-foreground">
            <Link to="/" className="hover:text-foreground">Home</Link>
            <Link to="/roadmap" className="hover:text-foreground">Roadmap</Link>
            <Link to="/auth" className="hover:text-foreground">Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
