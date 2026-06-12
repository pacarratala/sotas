import { useMemo, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { useSwipeTabs } from "@/hooks/useSwipeTabs";
import EmptyState from "@/components/app/EmptyState";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useNotes } from "@/hooks/useNotes";
import { useWorkspace } from "@/hooks/useWorkspace";
import { usePlan } from "@/hooks/usePlan";
import { TaskCard } from "@/components/app/TaskCard";
import {
  Search, CheckCircle2, BarChart3,
  FileDown, Loader2, Archive, StickyNote, ArchiveRestore, Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import sotasLogo from "@/assets/sotas-logo.png";

/* ═══════════════════════════════════════════════════
   Main Component
   ═══════════════════════════════════════════════════ */

type ArchiveTab = "tasks" | "notes";

export default function Archives() {
  const { user } = useAuth();
  const { tasks, toggleComplete, deleteTask, updateTask } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { notes, unarchiveNote, deleteNote } = useNotes(user?.id ?? null);
  const { workspace: workspaceFilter } = useWorkspace();
  const { isPro } = usePlan();
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState<ArchiveTab>("tasks");

  /* ── Archived notes ── */
  const archivedNotes = useMemo(() => {
    let list = notes.filter((n) => n.archived);
    if (workspaceFilter !== "all") list = list.filter((n) => n.workspace === workspaceFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      return list.filter((n) => n.title.toLowerCase().includes(q));
    }
    return list.sort((a, b) => (b.archived_at || b.updated_at).localeCompare(a.archived_at || a.updated_at));
  }, [notes, search, workspaceFilter]);

  /* ── Archived or completed tasks ── */
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (workspaceFilter !== "all" && t.workspace !== workspaceFilter) return false;
      if (!t.archived && !t.completed) return false;
      return true;
    });
  }, [tasks, workspaceFilter]);

  /* ── Search within filtered set ── */
  const visibleTasks = useMemo(() => {
    const list = [...filteredTasks].sort((a, b) => {
      const aDate = a.completed_at || a.archived_at || a.updated_at;
      const bDate = b.completed_at || b.archived_at || b.updated_at;
      return bDate.localeCompare(aDate);
    });
    if (search.trim()) {
      const q = search.toLowerCase();
      return list.filter((t) => t.title.toLowerCase().includes(q));
    }
    return list;
  }, [filteredTasks, search]);

  /* ── Group by date ── */
  const grouped = useMemo(() => {
    const groups: Record<string, typeof visibleTasks> = {};
    for (const t of visibleTasks) {
      const dateStr = t.completed_at || t.archived_at || t.updated_at;
      const key = dateStr ? format(parseISO(dateStr), "yyyy-MM-dd") : "Unknown";
      (groups[key] ||= []).push(t);
    }
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [visibleTasks]);

  /* ── CSV Export ── */
  const exportCSV = useCallback(() => {
    if (visibleTasks.length === 0) {
      toast.info("Nothing to export");
      return;
    }
    const projectMap = new Map(projects.map((p) => [p.id, p.name]));
    const headers = ["Title", "Status", "Priority", "Project", "Completed At", "Archived At", "Created At"];
    const rows = visibleTasks.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      t.completed ? "Completed" : "Archived",
      ["None", "Low", "Medium", "High"][t.priority] ?? "None",
      t.project_id ? (projectMap.get(t.project_id) ?? "—") : "—",
      t.completed_at ? format(parseISO(t.completed_at), "yyyy-MM-dd HH:mm") : "",
      t.archived_at ? format(parseISO(t.archived_at), "yyyy-MM-dd HH:mm") : "",
      format(parseISO(t.created_at), "yyyy-MM-dd HH:mm"),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sotas-archives-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported", { description: `${visibleTasks.length} tasks` });
  }, [visibleTasks, projects]);

  /* ── PDF Export (via printable HTML) ── */
  const exportPDF = useCallback(async () => {
    if (visibleTasks.length === 0) {
      toast.info("Nothing to export");
      return;
    }
    setExporting(true);
    try {
      const projectMap = new Map(projects.map((p) => [p.id, p.name]));

      const esc = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

      const priorityDot = (p: number) => {
        const colors = ["#94a3b8", "#3b82f6", "#f59e0b", "#ef4444"];
        const labels = ["None", "Low", "Medium", "High"];
        return `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:50%;background:${colors[p] ?? colors[0]};display:inline-block"></span>${labels[p] ?? "None"}</span>`;
      };

      const rows = visibleTasks.map((t) => `
        <tr>
          <td>${esc(t.title)}</td>
          <td><span class="badge ${t.completed ? "badge-done" : "badge-arch"}">${t.completed ? "Completed" : "Archived"}</span></td>
          <td>${priorityDot(t.priority ?? 0)}</td>
          <td>${esc(t.project_id ? (projectMap.get(t.project_id) ?? "—") : "—")}</td>
          <td style="color:#64748b">${t.completed_at ? format(parseISO(t.completed_at), "MMM d, yyyy") : "—"}</td>
        </tr>
      `).join("");

      const logoUrl = new URL(sotasLogo, window.location.origin).href;
      const generatedAt = format(new Date(), "MMMM d, yyyy 'at' HH:mm");

      const html = `
        <!doctype html><html><head><meta charset="utf-8"><title>Sotas — Archives Report</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Jura:wght@500;600;700&family=Inter:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
        <style>
          :root {
            --primary: #2c53e0;
            --primary-soft: #eef2ff;
            --ink: #0f172a;
            --muted: #64748b;
            --border: #e2e8f0;
          }
          * { box-sizing: border-box; }
          html, body { margin: 0; padding: 0; }
          body {
            font-family: 'Inter', -apple-system, sans-serif;
            color: var(--ink);
            background: #fff;
            padding: 48px 56px;
            font-size: 13px;
            line-height: 1.5;
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 20px;
            border-bottom: 2px solid var(--primary);
            margin-bottom: 28px;
          }
          .brand { display: flex; align-items: center; gap: 12px; }
          .brand img { height: 36px; width: auto; }
          .brand-text { display: flex; flex-direction: column; }
          .brand-name {
            font-family: 'Jura', sans-serif;
            font-weight: 600;
            font-size: 22px;
            letter-spacing: 0.02em;
            color: var(--ink);
            line-height: 1;
          }
          .brand-tag {
            font-family: 'Geist Mono', monospace;
            font-size: 10px;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.12em;
            margin-top: 4px;
          }
          .doc-meta { text-align: right; }
          .doc-title {
            font-family: 'Jura', sans-serif;
            font-weight: 700;
            font-size: 18px;
            color: var(--primary);
            line-height: 1.1;
          }
          .doc-date {
            font-family: 'Geist Mono', monospace;
            font-size: 10px;
            color: var(--muted);
            margin-top: 4px;
            text-transform: uppercase;
            letter-spacing: 0.08em;
          }
          .summary {
            display: flex;
            gap: 16px;
            margin-bottom: 28px;
          }
          .stat {
            flex: 1;
            background: var(--primary-soft);
            border-radius: 10px;
            padding: 14px 16px;
          }
          .stat-label {
            font-family: 'Geist Mono', monospace;
            font-size: 9px;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.1em;
            margin-bottom: 6px;
          }
          .stat-value {
            font-family: 'Jura', sans-serif;
            font-weight: 700;
            font-size: 20px;
            color: var(--primary);
            line-height: 1;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
            border: 1px solid var(--border);
            border-radius: 8px;
            overflow: hidden;
          }
          thead th {
            text-align: left;
            padding: 10px 12px;
            background: var(--primary);
            color: #fff;
            font-family: 'Geist Mono', monospace;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            font-weight: 500;
          }
          tbody td {
            padding: 9px 12px;
            border-bottom: 1px solid var(--border);
            vertical-align: middle;
          }
          tbody tr:last-child td { border-bottom: none; }
          tbody tr:nth-child(even) { background: #f8fafc; }
          .badge {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-family: 'Geist Mono', monospace;
            font-size: 10px;
            font-weight: 500;
            letter-spacing: 0.04em;
          }
          .badge-done { background: #dcfce7; color: #166534; }
          .badge-arch { background: #f1f5f9; color: #475569; }
          .footer {
            margin-top: 36px;
            padding-top: 16px;
            border-top: 1px solid var(--border);
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-family: 'Geist Mono', monospace;
            font-size: 10px;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.08em;
          }
          .footer-brand { color: var(--primary); font-weight: 500; }
          @media print {
            body { padding: 24px 32px; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
          }
        </style></head><body>
          <div class="header">
            <div class="brand">
              <img src="${logoUrl}" alt="Sotas" />
              <div class="brand-text">
                <span class="brand-name">Sotas</span>
                <span class="brand-tag">Master Your Time</span>
              </div>
            </div>
            <div class="doc-meta">
              <div class="doc-title">Archives Report</div>
              <div class="doc-date">${generatedAt}</div>
            </div>
          </div>

          <div class="summary">
            <div class="stat">
              <div class="stat-label">Total tasks</div>
              <div class="stat-value">${visibleTasks.length}</div>
            </div>
          </div>

          <table>
            <thead><tr>
              <th>Task</th><th>Status</th><th>Priority</th><th>Project</th><th>Date</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>

          <div class="footer">
            <span>Generated by <span class="footer-brand">Sotas</span></span>
            <span>${generatedAt}</span>
          </div>
        </body></html>
      `;

      const win = window.open("", "_blank");
      if (win) {
        win.document.write(html);
        win.document.close();
        setTimeout(() => {
          win.print();
          toast.success("PDF ready", { description: "Use your browser's print dialog to save as PDF." });
        }, 800);
      } else {
        toast.error("Pop-up blocked", { description: "Please allow pop-ups to export PDF." });
      }
    } finally {
      setExporting(false);
    }
  }, [visibleTasks, projects]);

  const swipeRef = useSwipeTabs<ArchiveTab>({
    tabs: ["tasks", "notes"] as const,
    current: activeTab,
    onChange: setActiveTab,
  });

  return (
    <div ref={swipeRef} className="h-full flex flex-col touch-pan-y">

      {/* ── Header ── */}
      <div className="h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-[15px] font-semibold text-primary">Archives</span>
          <div className="hidden sm:block h-5 w-px bg-border/70" aria-hidden="true" />
          <div className="inline-flex items-center h-8 rounded-md border border-border bg-muted/40 p-0.5">
            <button
              onClick={() => setActiveTab("tasks")}
              className={cn(
                "h-7 px-2.5 rounded-[4px] text-[13px] font-medium transition-colors inline-flex items-center gap-1.5",
                activeTab === "tasks"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Tasks
            </button>
            <button
              onClick={() => setActiveTab("notes")}
              className={cn(
                "h-7 px-2.5 rounded-[4px] text-[13px] font-medium transition-colors inline-flex items-center gap-1.5",
                activeTab === "notes"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <StickyNote className="h-3.5 w-3.5" /> Notes
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {activeTab === "tasks" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50"
                  disabled={exporting}
                  aria-label="Export"
                  title="Export"
                >
                  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">Export</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem onClick={exportCSV}>Export CSV</DropdownMenuItem>
                <DropdownMenuItem onClick={exportPDF}>Export PDF</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <span className="ml-1 text-[11px] font-medium text-muted-foreground bg-muted rounded-[4px] px-1.5 py-0.5 leading-none">
            {activeTab === "tasks" ? visibleTasks.length : archivedNotes.length}
          </span>
        </div>
      </div>

      {/* ── Reporting link (Pro, Tasks tab) ── */}
      {activeTab === "tasks" && isPro && (
        <div className="px-4 pt-3">
          <Link
            to="/statistics"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Looking for charts and trends?{" "}
            <span className="text-primary underline font-medium">Open Reporting →</span>
          </Link>
        </div>
      )}

      {/* ── Search ── */}
      <div className="px-3 py-3">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-background">
          <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={activeTab === "tasks" ? "Search archived tasks…" : "Search archived notes…"}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
          />
        </div>
      </div>

      {/* ── Content ── */}
      <div className="flex-1 overflow-y-auto px-2 space-y-4">
        {activeTab === "tasks" ? (
          visibleTasks.length === 0 ? (
            <EmptyState
              icon={Archive}
              title={search ? "No matching archived tasks" : "Your completed tasks will pile up here."}
              description={search ? undefined : "You'll see — it's satisfying."}
            />
          ) : (
            grouped.map(([date, groupTasks]) => (
              <div key={date}>
                <div className="px-2 pb-1 flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    {date === "Unknown" ? "Unknown" : format(parseISO(date), "MMM d, yyyy")}
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-[4px] px-1.5 py-0.5 leading-none">
                    {groupTasks.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {groupTasks.map((t) => (
                    <div key={t.id} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <TaskCard
                          task={t}
                          compact={false}
                          draggable={false}
                          onToggle={() => toggleComplete(t)}
                          onDelete={() => deleteTask(t.id)}
                          onUpdateTitle={(title) => updateTask(t.id, { title })}
                        />
                      </div>
                      {workspaceFilter === "all" && (t.workspace === "work" || t.workspace === "personal") && (
                        <span
                          className={cn(
                            "shrink-0 text-[10px] font-medium rounded-[4px] px-1.5 py-0.5 leading-none border",
                            t.workspace === "work"
                              ? "bg-primary/10 text-primary border-primary/20"
                              : "bg-muted text-muted-foreground border-border"
                          )}
                        >
                          {t.workspace === "work" ? "Work" : "Personal"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )
        ) : (
          archivedNotes.length === 0 ? (
            <EmptyState
              icon={StickyNote}
              title={search ? "No matching archived notes" : "Your archived notes will pile up here."}
            />
          ) : (
            archivedNotes.map((n) => (
              <div
                key={n.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 group"
              >
                <StickyNote className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{n.title || "Untitled"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Archived {n.archived_at ? format(parseISO(n.archived_at), "MMM d, yyyy") : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => { unarchiveNote(n.id); toast.success("Note restored"); }}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Restore note"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => { deleteNote(n.id); toast.success("Note deleted"); }}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    title="Delete permanently"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )
        )}
      </div>
    </div>
  );
}
