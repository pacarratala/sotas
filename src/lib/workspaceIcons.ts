import {
  Folder, Briefcase, Building2, Layers, FolderKanban,
  Target, Rocket, Compass, Flag,
  Lightbulb, Palette, FlaskConical, PenTool,
  Code2, Cpu, Database,
  BookOpen, GraduationCap, FileText,
  Users, Star,
} from "lucide-react";

/**
 * Lucide icon registry for user-created workspaces. Keys are stored on
 * `CustomWorkspace.icon` so the workspace object stays serializable.
 */
export const WS_ICONS = [
  "folder", "briefcase", "building", "layers", "kanban",
  "target", "rocket", "compass", "flag",
  "lightbulb", "palette", "flask", "pen",
  "code", "cpu", "database",
  "book", "graduation", "file",
  "users", "star",
] as const;

export type WsIconKey = typeof WS_ICONS[number];

export const WS_ICON_MAP: Record<WsIconKey, typeof Folder> = {
  folder: Folder, briefcase: Briefcase, building: Building2, layers: Layers, kanban: FolderKanban,
  target: Target, rocket: Rocket, compass: Compass, flag: Flag,
  lightbulb: Lightbulb, palette: Palette, flask: FlaskConical, pen: PenTool,
  code: Code2, cpu: Cpu, database: Database,
  book: BookOpen, graduation: GraduationCap, file: FileText,
  users: Users, star: Star,
};

export function resolveWsIcon(key: string): typeof Folder {
  return (WS_ICON_MAP as Record<string, typeof Folder>)[key] ?? Folder;
}
