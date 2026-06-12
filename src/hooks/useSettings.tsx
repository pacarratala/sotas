import { createContext, useContext, useState, type ReactNode } from "react";
import type { Workspace } from "./useWorkspace";

export type AvatarSize = "compact" | "standard" | "large";

export const AVATAR_SIZE_PX: Record<AvatarSize, { topbar: number; kanban: number }> = {
  compact: { topbar: 22, kanban: 18 },
  standard: { topbar: 28, kanban: 22 },
  large: { topbar: 34, kanban: 28 },
};

export type LandingView = "inbox" | "today" | "upcoming";
export type WeekStart = "monday" | "sunday";
export type TimeFormat = "12h" | "24h";

interface SettingsContextValue {
  funkyAvatars: boolean;
  setFunkyAvatars: (v: boolean) => void;
  avatarSize: AvatarSize;
  setAvatarSize: (v: AvatarSize) => void;
  defaultWorkspace: Workspace;
  setDefaultWorkspace: (v: Workspace) => void;
  landingView: LandingView;
  setLandingView: (v: LandingView) => void;
  weekStart: WeekStart;
  setWeekStart: (v: WeekStart) => void;
  timeFormat: TimeFormat;
  setTimeFormat: (v: TimeFormat) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  funkyAvatars: true,
  setFunkyAvatars: () => {},
  avatarSize: "standard",
  setAvatarSize: () => {},
  defaultWorkspace: "work",
  setDefaultWorkspace: () => {},
  landingView: "inbox",
  setLandingView: () => {},
  weekStart: "monday",
  setWeekStart: () => {},
  timeFormat: "24h",
  setTimeFormat: () => {},
});

function readLS<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

function writeLS(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export const DEFAULT_WORKSPACE_LS_KEY = "sotas_default_workspace";
export const LANDING_VIEW_LS_KEY = "sotas_landing_view";

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [funkyAvatars, setFunkyAvatarsRaw] = useState(() => readLS("plandot_funky_avatars", false));
  const [avatarSize, setAvatarSizeRaw] = useState<AvatarSize>(() => readLS("plandot_avatar_size", "standard"));
  const [defaultWorkspace, setDefaultWorkspaceRaw] = useState<Workspace>(() => readLS<Workspace>(DEFAULT_WORKSPACE_LS_KEY, "work"));
  const [landingView, setLandingViewRaw] = useState<LandingView>(() => readLS<LandingView>(LANDING_VIEW_LS_KEY, "inbox"));
  const [weekStart, setWeekStartRaw] = useState<WeekStart>(() => readLS<WeekStart>("sotas_week_start", "monday"));
  const [timeFormat, setTimeFormatRaw] = useState<TimeFormat>(() => readLS<TimeFormat>("sotas_time_format", "24h"));

  const setFunkyAvatars = (v: boolean) => { setFunkyAvatarsRaw(v); writeLS("plandot_funky_avatars", v); };
  const setAvatarSize = (v: AvatarSize) => { setAvatarSizeRaw(v); writeLS("plandot_avatar_size", v); };
  const setDefaultWorkspace = (v: Workspace) => { setDefaultWorkspaceRaw(v); writeLS(DEFAULT_WORKSPACE_LS_KEY, v); };
  const setLandingView = (v: LandingView) => { setLandingViewRaw(v); writeLS(LANDING_VIEW_LS_KEY, v); };
  const setWeekStart = (v: WeekStart) => { setWeekStartRaw(v); writeLS("sotas_week_start", v); };
  const setTimeFormat = (v: TimeFormat) => { setTimeFormatRaw(v); writeLS("sotas_time_format", v); };

  return (
    <SettingsContext.Provider value={{ funkyAvatars, setFunkyAvatars, avatarSize, setAvatarSize, defaultWorkspace, setDefaultWorkspace, landingView, setLandingView, weekStart, setWeekStart, timeFormat, setTimeFormat }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);
