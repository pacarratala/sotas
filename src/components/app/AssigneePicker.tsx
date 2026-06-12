import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Search, UserPlus, Check } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { humanizeHandle } from "@/lib/userDisplay";

interface Teammate {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
}

interface Props {
  /** Currently assigned user id (uuid) or null = unassigned. */
  value: string | null;
  /** Receives the new assignee uuid (or null to unassign). */
  onChange: (next: string | null) => void;
  currentUserId: string | null;
  currentUserName: string;
  triggerClassName: string;
}

/**
 * Jira-style Assignee picker — uuid mode.
 *  - "Me" (current user) at the top
 *  - All teammates (members of teams the current user belongs to)
 *  - Stores `assignee_id` (uuid), displays the resolved name.
 */
export function AssigneePicker({
  value,
  onChange,
  currentUserId,
  currentUserName,
  triggerClassName,
}: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [teammates, setTeammates] = useState<Teammate[]>([]);
  const [loading, setLoading] = useState(false);

  // Always need to resolve the currently assigned profile (even if not a teammate)
  const [resolvedAssignee, setResolvedAssignee] = useState<Teammate | null>(null);

  useEffect(() => {
    if (!value || value === currentUserId) {
      setResolvedAssignee(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: profs } = await (supabase as any).rpc("get_teammate_profiles", { _ids: [value] });
      if (cancelled) return;
      const p = (profs ?? [])[0];
      setResolvedAssignee(
        p ? { user_id: p.id, display_name: p.display_name ?? null, avatar_url: p.avatar_url ?? null } : null,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [value, currentUserId]);

  useEffect(() => {
    if (!open || !currentUserId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: rows } = await supabase.from("team_members").select("user_id");
        const ids = Array.from(
          new Set(((rows ?? []) as { user_id: string }[]).map((r) => r.user_id)),
        ).filter((id) => id !== currentUserId);
        if (ids.length === 0) {
          if (!cancelled) setTeammates([]);
          return;
        }
        const { data: profs } = await (supabase as any).rpc("get_teammate_profiles", { _ids: ids });
        if (cancelled) return;
        setTeammates(
          ((profs ?? []) as any[]).map((p: any) => ({
            user_id: p.id,
            display_name: p.display_name ?? null,
            avatar_url: p.avatar_url ?? null,
          })),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, currentUserId]);

  const allOptions = useMemo(() => {
    const opts: { id: string; name: string; isMe: boolean; avatar: string | null }[] = [
      { id: currentUserId ?? "me", name: currentUserName || "Me", isMe: true, avatar: null },
    ];
    for (const t of teammates) {
      const name =
        (t.display_name ?? "").trim() ||
        humanizeHandle((t.user_id ?? "").slice(0, 6)) ||
        "Teammate";
      opts.push({ id: t.user_id, name, isMe: false, avatar: t.avatar_url });
    }
    return opts;
  }, [teammates, currentUserId, currentUserName]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((o) => o.name.toLowerCase().includes(q));
  }, [allOptions, query]);

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  const selectedLabel = !value
    ? "Unassigned"
    : value === currentUserId
    ? currentUserName || "Me"
    : (resolvedAssignee?.display_name?.trim() ||
        humanizeHandle((value ?? "").slice(0, 6)) ||
        "Teammate");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(triggerClassName, "text-left flex items-center justify-between gap-2")}
          aria-label={`Assignee: ${selectedLabel}`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {value ? (
              <>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary text-[10px] font-semibold shrink-0">
                  {initials(selectedLabel)}
                </span>
                <span className="truncate">{selectedLabel}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Unassigned</span>
            )}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[--radix-popover-trigger-width] min-w-[260px] p-0"
        align="start"
      >
        <div className="p-2 border-b border-border">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people…"
              className="w-full h-8 pl-7 pr-2 text-sm bg-transparent border border-border rounded-[4px] outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
        </div>
        <div className="max-h-[240px] overflow-y-auto p-1">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="w-full text-left px-2 py-1.5 rounded-[4px] text-sm text-muted-foreground hover:bg-muted"
            >
              Unassigned
            </button>
          )}
          {filtered.length === 0 && !loading && (
            <p className="px-2 py-3 text-xs text-muted-foreground text-center">
              No teammates found
            </p>
          )}
          {filtered.map((o) => {
            const selected = value === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted",
                  selected && "bg-muted",
                )}
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary text-[10px] font-semibold shrink-0">
                  {initials(o.name)}
                </span>
                <span className="truncate">
                  {o.name}
                  {o.isMe && <span className="text-muted-foreground ml-1">(me)</span>}
                </span>
                {selected && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
              </button>
            );
          })}
        </div>
        <div className="border-t border-border p-1">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/teams");
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[4px] text-sm text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite a teammate
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
