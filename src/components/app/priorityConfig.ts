/**
 * Shared priority configuration — 3-level dot system.
 * High (3) = red, Medium (2) = amber, Low (1) = blue, None (0) = gray.
 */

export interface PriorityEntry {
  readonly value: number;
  readonly label: string;
  readonly textClass: string;
  readonly bgClass: string;
  readonly hex: string;
  readonly hcHex: string;
}

// Single source of truth for priority colors used across the app
// (Kanban cards, list cards, task modal, filters, etc).
// Hex values match the Kanban reference.
export const PRIORITY_CONFIG: readonly PriorityEntry[] = [
  {
    value: 0, label: "None",
    textClass: "text-gray-400 [.high-contrast_&]:text-gray-700 dark:[.high-contrast_&]:text-gray-200",
    bgClass:   "bg-gray-400/10 [.high-contrast_&]:bg-gray-700/20 dark:[.high-contrast_&]:bg-gray-200/20",
    hex: "#9ca3af", hcHex: "#374151",
  },
  {
    value: 1, label: "Low",
    textClass: "text-[#4b5563] dark:text-muted-foreground [.high-contrast_&]:text-gray-800 dark:[.high-contrast_&]:text-gray-100",
    bgClass:   "bg-gray-500/10 [.high-contrast_&]:bg-gray-700/20 dark:[.high-contrast_&]:bg-gray-200/20",
    hex: "#6b7280", hcHex: "#374151",
  },
  {
    value: 2, label: "Medium",
    textClass: "text-[#92400e] dark:text-amber-400 [.high-contrast_&]:text-amber-800 dark:[.high-contrast_&]:text-amber-200",
    bgClass:   "bg-amber-700/10 [.high-contrast_&]:bg-amber-800/20 dark:[.high-contrast_&]:bg-amber-300/20",
    hex: "#b45309", hcHex: "#92400e",
  },
  {
    value: 3, label: "High",
    textClass: "text-[#b91c1c] dark:text-red-400 [.high-contrast_&]:text-red-800 dark:[.high-contrast_&]:text-red-200",
    bgClass:   "bg-red-500/10 [.high-contrast_&]:bg-red-700/20 dark:[.high-contrast_&]:bg-red-300/20",
    hex: "#dc2626", hcHex: "#991b1b",
  },
] as const;

export function getPriorityConfig(priority: number) {
  return PRIORITY_CONFIG.find((p) => p.value === priority) ?? PRIORITY_CONFIG[0];
}
