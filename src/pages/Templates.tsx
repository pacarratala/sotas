import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Search, Plus, LayoutTemplate, X, Star, Pencil, Copy, Trash2, Play, RotateCcw, StarOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import EmptyState from "@/components/app/EmptyState";
import { ApplyTemplateDialog } from "@/components/templates/ApplyTemplateDialog";
import { EditTemplateOverrideDialog } from "@/components/templates/EditTemplateOverrideDialog";
import { EditTemplateTaskDialog, type EditableTemplateTask } from "@/components/templates/EditTemplateTaskDialog";
import {
  ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { useSwipeTabs } from "@/hooks/useSwipeTabs";


type Origin = "builtin" | "custom";
type Category = "seo" | "content" | "marketing" | "onboarding" | "audit" | "reporting" | "other";
type Priority = "low" | "medium" | "high";
type DefaultStatus = "todo" | "on_hold" | "in_progress";

interface Template {
  id: string;
  name: string;
  description: string | null;
  category: Category;
  icon: string;
  color: string;
  origin: Origin;
  owner_id: string | null;
  is_archived: boolean;
  applied_count: number;
  last_applied_at: string | null;
  // Set in-memory after merging template_overrides
  original_name?: string;
  original_description?: string | null;
  has_override?: boolean;
}

interface TemplateTask {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  priority: Priority;
  default_status: DefaultStatus;
  due_offset_days: number;
  sub_project_label: string | null;
  sort_order: number;
}

type Tab = "all" | "builtin" | "mine";
type SortMode = "most-used" | "recently-used" | "alphabetical" | "by-category";


const CATEGORIES: { value: Category; label: string }[] = [
  { value: "seo", label: "SEO" },
  { value: "content", label: "Content" },
  { value: "marketing", label: "Marketing" },
  { value: "onboarding", label: "Onboarding" },
  { value: "audit", label: "Audit" },
  { value: "reporting", label: "Reporting" },
  { value: "other", label: "Other" },
];

// Maps Sotas palette names → tailwind-friendly tokens (bg/text)
const COLOR_MAP: Record<string, { bg: string; text: string; chip: string }> = {
  indigo:  { bg: "bg-indigo-100",  text: "text-indigo-600",  chip: "bg-indigo-50 text-indigo-700" },
  pink:    { bg: "bg-pink-100",    text: "text-pink-600",    chip: "bg-pink-50 text-pink-700" },
  amber:   { bg: "bg-amber-100",   text: "text-amber-700",   chip: "bg-amber-50 text-amber-700" },
  teal:    { bg: "bg-teal-100",    text: "text-teal-600",    chip: "bg-teal-50 text-teal-700" },
  emerald: { bg: "bg-emerald-100", text: "text-emerald-600", chip: "bg-emerald-50 text-emerald-700" },
  sky:     { bg: "bg-sky-100",     text: "text-sky-600",     chip: "bg-sky-50 text-sky-700" },
  violet:  { bg: "bg-violet-100",  text: "text-violet-600",  chip: "bg-violet-50 text-violet-700" },
  rose:    { bg: "bg-rose-100",    text: "text-rose-600",    chip: "bg-rose-50 text-rose-700" },
};

const colorOf = (c: string) => COLOR_MAP[c] ?? COLOR_MAP.indigo;

const PRIORITY_PILL: Record<Priority, string> = {
  low:    "bg-blue-50 text-blue-700",
  medium: "bg-amber-50 text-amber-700",
  high:   "bg-red-50 text-red-700",
};

const STATUS_LABEL: Record<DefaultStatus, string> = {
  todo: "To do",
  on_hold: "On hold",
  in_progress: "In progress",
};

function useDebounce<T>(value: T, delay = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export default function Templates() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("all");
  const [selectedCats, setSelectedCats] = useState<Category[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 200);
  const [openId, setOpenId] = useState<string | null>(null);
  const [applyId, setApplyId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("most-used");


  // Honor ?open=<id> and ?apply=<id> query params
  useEffect(() => {
    const o = searchParams.get("open");
    const a = searchParams.get("apply");
    if (o) {
      setOpenId(o);
      searchParams.delete("open");
    }
    if (a) {
      setApplyId(a);
      searchParams.delete("apply");
    }
    if (o || a) setSearchParams(searchParams, { replace: true });
  }, []);

  const { data: rawTemplates = [], isLoading } = useQuery({
    queryKey: ["templates"],
    queryFn: async (): Promise<Template[]> => {
      const { data, error } = await supabase
        .from("templates")
        .select("*")
        .eq("is_archived", false)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Template[];
    },
  });

  const { data: overrides = [] } = useQuery({
    queryKey: ["template-overrides", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("template_overrides")
        .select("template_id, name, description")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as { template_id: string; name: string | null; description: string | null }[];
    },
  });

  const templates = useMemo<Template[]>(() => {
    const map = new Map(overrides.map((o) => [o.template_id, o]));
    return rawTemplates.map((t) => {
      const o = map.get(t.id);
      if (!o) return { ...t, original_name: t.name, original_description: t.description, has_override: false };
      return {
        ...t,
        name: o.name ?? t.name,
        description: o.description ?? t.description,
        original_name: t.name,
        original_description: t.description,
        has_override: true,
      };
    });
  }, [rawTemplates, overrides]);

  const { data: taskCounts = {} } = useQuery({
    queryKey: ["template-task-counts"],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from("template_tasks")
        .select("template_id");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data ?? []) counts[row.template_id] = (counts[row.template_id] ?? 0) + 1;
      return counts;
    },
  });

  // Per-user favorites
  const { data: favoriteIds = new Set<string>() } = useQuery({
    queryKey: ["template-favorites", user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await (supabase as any)
        .from("template_favorites")
        .select("template_id")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((r: any) => r.template_id as string);
    },
    select: (data: any): Set<string> =>
      data instanceof Set ? data : new Set<string>(Array.isArray(data) ? data : []),
  });


  const toggleFavorite = async (templateId: string) => {
    if (!user?.id) return;
    const isFav = favoriteIds.has(templateId);
    if (isFav) {
      const { error } = await (supabase as any)
        .from("template_favorites")
        .delete()
        .eq("user_id", user.id)
        .eq("template_id", templateId);
      if (error) { toast.error(error.message); return; }
    } else {
      const { error } = await (supabase as any)
        .from("template_favorites")
        .insert({ user_id: user.id, template_id: templateId });
      if (error) { toast.error(error.message); return; }
    }
    qc.invalidateQueries({ queryKey: ["template-favorites", user.id] });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (tab === "builtin" && t.origin !== "builtin") return false;
      if (tab === "mine" && (t.origin !== "custom" || t.owner_id !== user?.id)) return false;
      if (selectedCats.length > 0 && !selectedCats.includes(t.category)) return false;
      if (q && !`${t.name} ${t.description ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [templates, tab, selectedCats, search, user?.id]);

  // Apply chosen sort. "by-category" is rendered as grouped sections later.
  const sorted = useMemo(() => {
    const arr = [...filtered];
    switch (sortMode) {
      case "most-used":
        arr.sort((a, b) => {
          const d = (b.applied_count ?? 0) - (a.applied_count ?? 0);
          if (d !== 0) return d;
          const at = a.last_applied_at ? new Date(a.last_applied_at).getTime() : 0;
          const bt = b.last_applied_at ? new Date(b.last_applied_at).getTime() : 0;
          return bt - at;
        });
        break;
      case "recently-used":
        arr.sort((a, b) => {
          const at = a.last_applied_at ? new Date(a.last_applied_at).getTime() : -1;
          const bt = b.last_applied_at ? new Date(b.last_applied_at).getTime() : -1;
          return bt - at;
        });
        break;
      case "alphabetical":
        arr.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "by-category":
        arr.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
        break;
    }
    return arr;
  }, [filtered, sortMode]);

  // Favorites visible under the current filters (separate row at the top).
  const favoritesToShow = useMemo(
    () => sorted.filter((t) => favoriteIds.has(t.id)),
    [sorted, favoriteIds],
  );

  // Grouping for "by-category" sort mode.
  const groupedByCategory = useMemo(() => {
    if (sortMode !== "by-category") return null;
    const groups: Record<string, Template[]> = {};
    for (const t of sorted) (groups[t.category] ||= []).push(t);
    return groups;
  }, [sorted, sortMode]);


  const toggleCat = (c: Category) =>
    setSelectedCats((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const clearFilters = () => {
    setSelectedCats([]);
    setSearchInput("");
    setTab("all");
  };

  const [customizeId, setCustomizeId] = useState<string | null>(null);

  const handleDeleteTemplate = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    const { error } = await supabase.from("templates").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Template deleted");
    qc.invalidateQueries({ queryKey: ["templates"] });
    qc.invalidateQueries({ queryKey: ["template-task-counts"] });
  };

  const handleResetOverride = async (id: string) => {
    if (!user?.id) return;
    const { error } = await (supabase as any)
      .from("template_overrides")
      .delete()
      .eq("user_id", user.id)
      .eq("template_id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Reset to default");
    qc.invalidateQueries({ queryKey: ["template-overrides", user.id] });
  };

  const handleDuplicateTemplate = async (sourceId: string) => {
    if (!user?.id) return;
    const source = templates.find((x) => x.id === sourceId);
    if (!source) return;
    try {
      const { data: newTpl, error: tplErr } = await supabase
        .from("templates")
        .insert({
          name: `${source.original_name ?? source.name} (copy)`,
          description: source.original_description ?? source.description,
          category: source.category,
          icon: source.icon,
          color: source.color,
          origin: "custom",
          owner_id: user.id,
          is_archived: false,
          applied_count: 0,
          last_applied_at: null,
        })
        .select("id")
        .single();
      if (tplErr) throw tplErr;
      const { data: srcTasks } = await supabase
        .from("template_tasks")
        .select("*")
        .eq("template_id", sourceId)
        .order("sort_order", { ascending: true });
      if (srcTasks && srcTasks.length > 0) {
        const payload = srcTasks.map((t: any) => ({
          template_id: newTpl!.id,
          title: t.title,
          description: t.description,
          priority: t.priority,
          default_status: t.default_status,
          due_offset_days: t.due_offset_days,
          sub_project_label: t.sub_project_label,
          sort_order: t.sort_order,
        }));
        await supabase.from("template_tasks").insert(payload);
      }
      toast.success("Template duplicated");
      qc.invalidateQueries({ queryKey: ["templates"] });
      qc.invalidateQueries({ queryKey: ["template-task-counts"] });
      setTab("mine");
      setApplyId(newTpl!.id);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to duplicate");
    }
  };

  const renderCard = (t: Template) => {
    const isOwn = t.origin === "custom" && t.owner_id === user?.id;
    return (
      <ContextMenu key={t.id}>
        <ContextMenuTrigger asChild>
          <div>
            <TemplateCard
              template={t}
              taskCount={taskCounts[t.id] ?? 0}
              isFavorite={favoriteIds.has(t.id)}
              onToggleFavorite={() => toggleFavorite(t.id)}
              onClick={() => setOpenId(t.id)}
            />
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuItem onClick={() => setApplyId(t.id)}>
            <Play className="h-3.5 w-3.5 mr-2" /> Use template
          </ContextMenuItem>
          {isOwn ? (
            <ContextMenuItem onClick={() => navigate(`/templates/${t.id}/edit`)}>
              <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
            </ContextMenuItem>
          ) : (
            <ContextMenuItem onClick={() => setCustomizeId(t.id)}>
              <Pencil className="h-3.5 w-3.5 mr-2" /> Customize…
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={() => handleDuplicateTemplate(t.id)}>
            <Copy className="h-3.5 w-3.5 mr-2" /> Duplicate
          </ContextMenuItem>
          <ContextMenuItem onClick={() => toggleFavorite(t.id)}>
            {favoriteIds.has(t.id) ? (
              <><StarOff className="h-3.5 w-3.5 mr-2" /> Remove from favorites</>
            ) : (
              <><Star className="h-3.5 w-3.5 mr-2" /> Add to favorites</>
            )}
          </ContextMenuItem>
          {t.has_override && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onClick={() => handleResetOverride(t.id)}>
                <RotateCcw className="h-3.5 w-3.5 mr-2" /> Reset to default
              </ContextMenuItem>
            </>
          )}
          {isOwn && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                onClick={() => handleDeleteTemplate(t.id)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  const categoryLabel = (c: string) =>
    CATEGORIES.find((x) => x.value === (c as Category))?.label ?? c;

  const swipeRef = useSwipeTabs<Tab>({
    tabs: ["all", "builtin", "mine"] as const,
    current: tab,
    onChange: setTab,
  });

  return (
    <div ref={swipeRef} className="flex-1 overflow-y-auto bg-background touch-pan-y">
      <div className="w-full px-6 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Templates</h1>
          <Button
            size="sm"
            onClick={() => navigate("/templates/new")}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            New template
          </Button>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col gap-3 mb-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Tabs — "Scheduled" hidden until recurrences ship (Piste 3.5) */}
            <div className="inline-flex rounded-md border border-border bg-card p-0.5">
              {(["all", "builtin", "mine"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "px-3 py-1 text-xs font-medium rounded-sm transition-colors",
                    tab === t
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t === "all" ? "All" : t === "builtin" ? "Built-in" : "Mine"}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search templates…"
                className="h-8 pl-8 pr-7 text-xs"
              />
              {searchInput && (
                <button
                  onClick={() => setSearchInput("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Category chips + sort dropdown */}
          <div className="flex items-center gap-3">
            <style>{`.templates-chips::-webkit-scrollbar { display: none; }`}</style>
            <div
              className="templates-chips flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 flex-1 min-w-0"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" } as React.CSSProperties}
            >
              {CATEGORIES.map((c) => {
                const active = selectedCats.includes(c.value);
                return (
                  <button
                    key={c.value}
                    onClick={() => toggleCat(c.value)}
                    className={cn(
                      "shrink-0 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:text-foreground",
                    )}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
              <SelectTrigger className="h-8 text-xs w-[180px] shrink-0">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="most-used">Most used</SelectItem>
                <SelectItem value="recently-used">Recently used</SelectItem>
                <SelectItem value="alphabetical">Alphabetical</SelectItem>
                <SelectItem value="by-category">By category</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Body */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[14px]">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-40 rounded-lg border border-border bg-card animate-pulse" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <div className="py-16">
            <EmptyState
              icon={LayoutTemplate}
              title="No templates found"
              description="Try removing filters or create your own."
            >
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
                <Button size="sm" onClick={() => navigate("/templates/new")}>
                  <Plus className="h-4 w-4 mr-1.5" />
                  New template
                </Button>
              </div>
            </EmptyState>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {favoritesToShow.length > 0 && (
              <section>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground mb-3">
                  Favorites
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[14px]">
                  {favoritesToShow.map(renderCard)}
                </div>
              </section>
            )}

            {groupedByCategory ? (
              Object.entries(groupedByCategory).map(([cat, items]) => (
                <section key={cat}>
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground mb-3">
                    {categoryLabel(cat)}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[14px]">
                    {items.map(renderCard)}
                  </div>
                </section>
              ))
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[14px]">
                {sorted.map(renderCard)}
              </div>
            )}
          </div>
        )}

      </div>


      <TemplateDetailDialog
        templateId={openId}
        template={templates.find((t) => t.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onEdit={(id) => { setOpenId(null); navigate(`/templates/${id}/edit`); }}
        onCustomize={(id) => { setOpenId(null); setCustomizeId(id); }}
        onDelete={async (id) => {
          await handleDeleteTemplate(id);
          setOpenId(null);
        }}
        onUseTemplate={(id) => {
          setOpenId(null);
          setApplyId(id);
        }}
        onDuplicated={(id) => {
          setOpenId(null);
          setTab("mine");
          setApplyId(id);
        }}
      />
      <ApplyTemplateDialog
        open={!!applyId}
        template={(() => {
          const t = templates.find((x) => x.id === applyId);
          return t ? { id: t.id, name: t.name, color: t.color } : null;
        })()}
        onClose={() => setApplyId(null)}
      />
      <EditTemplateOverrideDialog
        open={!!customizeId}
        onClose={() => setCustomizeId(null)}
        templateId={customizeId}
        originalName={templates.find((t) => t.id === customizeId)?.original_name ?? ""}
        originalDescription={templates.find((t) => t.id === customizeId)?.original_description ?? null}
        currentName={templates.find((t) => t.id === customizeId)?.name ?? ""}
        currentDescription={templates.find((t) => t.id === customizeId)?.description ?? null}
        hasOverride={!!templates.find((t) => t.id === customizeId)?.has_override}
      />
    </div>
  );
}

function formatLastUsed(iso: string | null): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  const day = Math.floor(diffMs / 86_400_000);
  if (day <= 0) return "today";
  if (day === 1) return "yesterday";
  if (day < 30) return `${day}d ago`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month}mo ago`;
  return `${Math.floor(day / 365)}y ago`;
}

function TemplateCard({
  template,
  taskCount,
  isFavorite,
  onToggleFavorite,
  onClick,
}: {
  template: Template;
  taskCount: number;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClick: () => void;
}) {
  const c = colorOf(template.color);
  const catLabel = CATEGORIES.find((x) => x.value === template.category)?.label ?? template.category;
  const neverUsed = !template.applied_count;
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      data-tour="template-card"
      data-template-name={template.name}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="relative text-left rounded-lg border border-border bg-card hover:border-primary/40 hover:shadow-sm transition-all p-4 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-primary/40"
    >
      {/* Favorite star — top-right corner */}
      <button
        type="button"
        aria-label={isFavorite ? "Unfavorite template" : "Favorite template"}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        className={cn(
          "absolute top-2 right-2 inline-flex items-center justify-center h-6 w-6 rounded-md transition-colors",
          isFavorite
            ? "text-primary"
            : "text-muted-foreground/40 opacity-0 group-hover:opacity-100 hover:text-foreground",
        )}
      >
        <Star className={cn("h-[14px] w-[14px]", isFavorite && "fill-current")} />
      </button>

      <div className="flex items-start justify-between mb-3 pr-7">
        <div className={cn("h-8 w-8 rounded-md flex items-center justify-center", c.bg)}>
          <LayoutTemplate className={cn("h-4 w-4", c.text)} />
        </div>
        <div className="flex items-center gap-1.5">
          {template.has_override && (
            <span
              className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700"
              title="You have customized this template"
            >
              Customized
            </span>
          )}
          <span
            className={cn(
              "text-[10px] font-medium px-2 py-0.5 rounded-full",
              template.origin === "builtin"
                ? "bg-muted text-muted-foreground"
                : "bg-indigo-100 text-indigo-700",
            )}
          >
            {template.origin === "builtin" ? "Built-in" : "Custom"}
          </span>
        </div>
      </div>
      <div
        className="text-[15px] font-medium leading-tight mb-1 line-clamp-2"
        title={template.name}
      >
        {template.name}
      </div>
      <p className="text-xs text-muted-foreground line-clamp-3 min-h-[3.75em]">
        {template.description || "No description"}
      </p>
      <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/60">
        <span className="text-xs text-muted-foreground/80">
          {taskCount} task{taskCount === 1 ? "" : "s"}
        </span>
        <span className={cn("text-[10px] font-medium px-2 py-0.5 rounded-full", c.chip)}>
          {catLabel}
        </span>
      </div>
      {/* Usage metadata */}
      <div className="mt-2 text-[11px] text-muted-foreground/80">
        {neverUsed ? (
          <span className="italic text-muted-foreground/60">Never used yet</span>
        ) : (
          <>
            Applied {template.applied_count} time{template.applied_count === 1 ? "" : "s"}
            {template.last_applied_at && (
              <> · Last used {formatLastUsed(template.last_applied_at)}</>
            )}
          </>
        )}
      </div>
    </div>
  );
}


function TemplateDetailDialog({
  templateId,
  template,
  onClose,
  onUseTemplate,
  onEdit,
  onCustomize,
  onDelete,
  onDuplicated,
}: {
  templateId: string | null;
  template: Template | null;
  onClose: () => void;
  onUseTemplate: (id: string) => void;
  onEdit: (id: string) => void;
  onCustomize: (id: string) => void;
  onDelete: (id: string) => void | Promise<void>;
  onDuplicated: (newId: string) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [duplicating, setDuplicating] = useState(false);
  const [editTask, setEditTask] = useState<EditableTemplateTask | null>(null);
  const { data: tasks = [] } = useQuery({
    queryKey: ["template-tasks", templateId],
    enabled: !!templateId,
    queryFn: async (): Promise<TemplateTask[]> => {
      const { data, error } = await supabase
        .from("template_tasks")
        .select("*")
        .eq("template_id", templateId!)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as TemplateTask[];
    },
  });

  const handleDuplicate = async () => {
    if (!template || !user) return;
    setDuplicating(true);
    try {
      const { data: newTpl, error: tplErr } = await supabase
        .from("templates")
        .insert({
          name: `${template.name} (copy)`,
          description: template.description,
          category: template.category,
          icon: template.icon,
          color: template.color,
          origin: "custom",
          owner_id: user.id,
          is_archived: false,
          applied_count: 0,
          last_applied_at: null,
        })
        .select("id")
        .single();
      if (tplErr) throw tplErr;

      const { data: srcTasks, error: tErr } = await supabase
        .from("template_tasks")
        .select("*")
        .eq("template_id", template.id)
        .order("sort_order", { ascending: true });
      if (tErr) throw tErr;

      const srcTaskIds = (srcTasks ?? []).map((t: any) => t.id);
      let srcItems: any[] = [];
      if (srcTaskIds.length > 0) {
        const { data: items, error: iErr } = await supabase
          .from("template_task_checklist_items")
          .select("*")
          .in("template_task_id", srcTaskIds);
        if (iErr) throw iErr;
        srcItems = items ?? [];
      }

      const idMap = new Map<string, string>();
      if ((srcTasks ?? []).length > 0) {
        const payload = (srcTasks ?? []).map((t: any) => ({
          template_id: newTpl!.id,
          title: t.title,
          description: t.description,
          priority: t.priority,
          default_status: t.default_status,
          due_offset_days: t.due_offset_days,
          sub_project_label: t.sub_project_label,
          sort_order: t.sort_order,
        }));
        const { data: inserted, error: insErr } = await supabase
          .from("template_tasks")
          .insert(payload)
          .select("id, title, sort_order");
        if (insErr) throw insErr;
        (srcTasks ?? []).forEach((src: any) => {
          const match = (inserted ?? []).find(
            (n: any) => n.title === src.title && n.sort_order === src.sort_order
          );
          if (match) idMap.set(src.id, match.id);
        });
      }

      if (srcItems.length > 0 && idMap.size > 0) {
        const itemsPayload = srcItems
          .map((it: any) => {
            const newTaskId = idMap.get(it.template_task_id);
            if (!newTaskId) return null;
            return {
              template_task_id: newTaskId,
              title: it.title,
              sort_order: it.sort_order,
            };
          })
          .filter(Boolean) as any[];
        if (itemsPayload.length > 0) {
          const { error: itemsErr } = await supabase
            .from("template_task_checklist_items")
            .insert(itemsPayload);
          if (itemsErr) throw itemsErr;
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["templates"] });
      toast.success("Template duplicated");
      onDuplicated(newTpl!.id);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Failed to duplicate template");
    } finally {
      setDuplicating(false);
    }
  };

  if (!template) return null;
  const c = colorOf(template.color);
  const catLabel = CATEGORIES.find((x) => x.value === template.category)?.label ?? template.category;
  const canEdit = template.origin === "custom" && template.owner_id === user?.id;

  // Group tasks by sub_project_label
  const groups = tasks.reduce<Record<string, TemplateTask[]>>((acc, t) => {
    const key = t.sub_project_label ?? "Ungrouped";
    (acc[key] ||= []).push(t);
    return acc;
  }, {});

  return (
    <Dialog open={!!templateId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className={cn("h-10 w-10 rounded-md flex items-center justify-center shrink-0", c.bg)}>
              <LayoutTemplate className={cn("h-5 w-5", c.text)} />
            </div>
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-lg">{template.name}</DialogTitle>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <Badge variant="secondary" className={cn("text-[10px]", c.chip)}>{catLabel}</Badge>
                <Badge variant="outline" className="text-[10px]">
                  {template.origin === "builtin" ? "Built-in" : "Custom"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {tasks.length} task{tasks.length === 1 ? "" : "s"}
                  {Object.keys(groups).length > 1 && ` · ${Object.keys(groups).length} sub-projects`}
                </span>
              </div>
            </div>
          </div>
          {template.description && (
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed">{template.description}</p>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto -mx-6 px-6 py-2 space-y-5">
          {Object.keys(groups).length === 0 ? (
            <div className="text-sm text-muted-foreground py-8 text-center">
              No tasks in this template yet.
            </div>
          ) : (
            Object.entries(groups).map(([label, items]) => (
              <div key={label}>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  {label}
                </h4>
                <div className="space-y-1.5">
                  {items.map((t) => {
                    const row = (
                      <div
                        key={t.id}
                        className="flex items-center gap-3 p-2.5 rounded-md border border-border bg-card"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{t.title}</div>
                          {t.description && (
                            <div className="text-xs text-muted-foreground truncate">{t.description}</div>
                          )}
                        </div>
                        <span className={cn("text-[10px] font-medium px-2 py-0.5 rounded-full", PRIORITY_PILL[t.priority])}>
                          {t.priority}
                        </span>
                        <span className="text-[10px] text-muted-foreground tabular-nums w-20 text-right">
                          {t.due_offset_days === 0
                            ? "Same day"
                            : t.due_offset_days > 0
                            ? `+${t.due_offset_days} day${t.due_offset_days === 1 ? "" : "s"}`
                            : `${t.due_offset_days} day${t.due_offset_days === -1 ? "" : "s"}`}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground w-20 text-center">
                          {STATUS_LABEL[t.default_status]}
                        </span>
                      </div>
                    );
                    if (!canEdit) return row;
                    return (
                      <ContextMenu key={t.id}>
                        <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
                        <ContextMenuContent className="w-44">
                          <ContextMenuItem onClick={() => setEditTask({
                            id: t.id,
                            template_id: t.template_id,
                            title: t.title,
                            description: t.description,
                            priority: t.priority,
                            default_status: t.default_status,
                            due_offset_days: t.due_offset_days,
                          })}>
                            <Pencil className="h-3.5 w-3.5 mr-2" /> Edit task…
                          </ContextMenuItem>
                          <ContextMenuItem
                            onClick={async () => {
                              const { error } = await supabase.from("template_tasks").insert({
                                template_id: t.template_id,
                                title: `${t.title} (copy)`,
                                description: t.description,
                                priority: t.priority,
                                default_status: t.default_status,
                                due_offset_days: t.due_offset_days,
                                sub_project_label: t.sub_project_label,
                                sort_order: t.sort_order + 1,
                              });
                              if (error) { toast.error(error.message); return; }
                              toast.success("Task duplicated");
                              queryClient.invalidateQueries({ queryKey: ["template-tasks", t.template_id] });
                              queryClient.invalidateQueries({ queryKey: ["template-task-counts"] });
                            }}
                          >
                            <Copy className="h-3.5 w-3.5 mr-2" /> Duplicate task
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={async () => {
                              if (!window.confirm("Delete this task?")) return;
                              const { error } = await supabase.from("template_tasks").delete().eq("id", t.id);
                              if (error) { toast.error(error.message); return; }
                              toast.success("Task deleted");
                              queryClient.invalidateQueries({ queryKey: ["template-tasks", t.template_id] });
                              queryClient.invalidateQueries({ queryKey: ["template-task-counts"] });
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete task
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <DialogFooter className="border-t pt-4 gap-2 sm:gap-2">
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => template && onDelete(template.id)}
              className="text-destructive hover:text-destructive hover:bg-destructive/10 mr-auto"
            >
              Delete
            </Button>
          )}
          {canEdit ? (
            <Button variant="outline" size="sm" onClick={() => template && onEdit(template.id)}>
              Edit
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => template && onCustomize(template.id)}>
              Customize…
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleDuplicate} disabled={duplicating}>
            {duplicating ? "Duplicating…" : "Duplicate"}
          </Button>
          <Button size="sm" onClick={() => template && onUseTemplate(template.id)}>
            Use template
          </Button>
        </DialogFooter>
      </DialogContent>
      <EditTemplateTaskDialog
        open={!!editTask}
        task={editTask}
        onClose={() => setEditTask(null)}
      />
    </Dialog>
  );
}
