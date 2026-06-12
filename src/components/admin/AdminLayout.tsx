import { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users as UsersIcon, Key, CreditCard, BarChart3,
  ScrollText, Settings as SettingsIcon, LogOut, ShieldAlert, MessageSquare,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";

const nav = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/users", label: "Users", icon: UsersIcon },
  { to: "/admin/feedback", label: "Feedback", icon: MessageSquare },
  { to: "/admin/pro-keys", label: "Pro Keys", icon: Key },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/logs", label: "Logs", icon: ScrollText },
  { to: "/admin/settings", label: "Settings", icon: SettingsIcon },
];

interface Props { children: ReactNode }

export function AdminLayout({ children }: Props) {
  const navigate = useNavigate();
  const { roles, session, clearSession } = useAdminAuth();

  const sessionMinsLeft = session
    ? Math.max(0, Math.round((new Date(session.expires_at).getTime() - Date.now()) / 60000))
    : 0;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-mono text-[13px]">
      {/* Top bar */}
      <header className="h-11 border-b border-neutral-800 bg-neutral-900 flex items-center justify-between px-3 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <Link to="/admin" className="text-sm font-semibold tracking-tight font-sans">
            Sotas <span className="text-neutral-500 font-normal">·</span> Admin
          </Link>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-red-400 bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 rounded">
            <ShieldAlert className="h-3 w-3" /> Admin Mode
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-neutral-400">
          <span className="hidden sm:inline">Roles: {roles.join(", ") || "—"}</span>
          <span className="hidden sm:inline">· Session: {sessionMinsLeft}m</span>
          <button
            onClick={() => { clearSession(); navigate("/inbox"); }}
            className="inline-flex items-center gap-1 h-7 px-2 rounded border border-neutral-800 hover:border-neutral-600 hover:bg-neutral-800 text-neutral-300"
          >
            <LogOut className="h-3 w-3" /> Exit admin
          </button>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside className="w-52 shrink-0 border-r border-neutral-800 bg-neutral-925 min-h-[calc(100vh-44px)] py-3 px-2" style={{ background: "#0a0a0a" }}>
          <nav className="flex flex-col gap-0.5">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2 h-8 px-2 rounded text-[12px] transition-colors ${
                    isActive
                      ? "bg-neutral-800 text-neutral-100"
                      : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900"
                  }`
                }
              >
                <item.icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0 p-6 font-sans text-[14px]">{children}</main>
      </div>
    </div>
  );
}
