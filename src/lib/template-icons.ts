import {
  IconRocket,
  IconTargetArrow,
  IconRoute,
  IconFlag3,
  IconRefresh,
  IconCalendarRepeat,
  IconRotateClockwise,
  IconEdit,
  IconBulb,
  IconPalette,
  IconChartLine,
  IconMicroscope,
  IconPresentationAnalytics,
  IconMessageCircle,
  IconLink,
  IconMailForward,
  IconChecklist,
  IconShieldCheck,
  IconArrowsTransferUp,
  IconTools,
  IconTemplate,
  type IconProps,
} from "@tabler/icons-react";
import type { ComponentType } from "react";

export type TemplateIconName =
  | "ti-rocket"
  | "ti-target-arrow"
  | "ti-route"
  | "ti-flag-3"
  | "ti-refresh"
  | "ti-calendar-repeat"
  | "ti-rotate-clockwise"
  | "ti-edit"
  | "ti-bulb"
  | "ti-palette"
  | "ti-chart-line"
  | "ti-microscope"
  | "ti-presentation-analytics"
  | "ti-message-circle"
  | "ti-link"
  | "ti-mail-forward"
  | "ti-checklist"
  | "ti-shield-check"
  | "ti-arrows-transfer-up"
  | "ti-tools";

export interface TemplateIconEntry {
  name: TemplateIconName;
  label: string;
  group: number;
  Icon: ComponentType<IconProps>;
}

export const TEMPLATE_ICONS: TemplateIconEntry[] = [
  // Group 1 — Start & structure
  { name: "ti-rocket", label: "Kickoff or launch", group: 1, Icon: IconRocket },
  { name: "ti-target-arrow", label: "Objective or strategic focus", group: 1, Icon: IconTargetArrow },
  { name: "ti-route", label: "Roadmap or sequence", group: 1, Icon: IconRoute },
  { name: "ti-flag-3", label: "Milestone or checkpoint", group: 1, Icon: IconFlag3 },
  // Group 2 — Cycle & recurrence
  { name: "ti-refresh", label: "Routine maintenance", group: 2, Icon: IconRefresh },
  { name: "ti-calendar-repeat", label: "Recurring on a calendar", group: 2, Icon: IconCalendarRepeat },
  { name: "ti-rotate-clockwise", label: "Sprint or cycle", group: 2, Icon: IconRotateClockwise },
  // Group 3 — Creation & content
  { name: "ti-edit", label: "Writing or content", group: 3, Icon: IconEdit },
  { name: "ti-bulb", label: "Ideation or brainstorming", group: 3, Icon: IconBulb },
  { name: "ti-palette", label: "Visual creation or design", group: 3, Icon: IconPalette },
  // Group 4 — Analysis & reporting
  { name: "ti-chart-line", label: "Performance or trend", group: 4, Icon: IconChartLine },
  { name: "ti-microscope", label: "Audit or deep analysis", group: 4, Icon: IconMicroscope },
  { name: "ti-presentation-analytics", label: "Report or deliverable", group: 4, Icon: IconPresentationAnalytics },
  // Group 5 — Communication & link
  { name: "ti-message-circle", label: "Communication or follow-up", group: 5, Icon: IconMessageCircle },
  { name: "ti-link", label: "Networking or backlinks", group: 5, Icon: IconLink },
  { name: "ti-mail-forward", label: "Outreach or prospecting", group: 5, Icon: IconMailForward },
  // Group 6 — Verification & quality
  { name: "ti-checklist", label: "Verification checklist", group: 6, Icon: IconChecklist },
  { name: "ti-shield-check", label: "QA or validation", group: 6, Icon: IconShieldCheck },
  // Group 7 — Transformation
  { name: "ti-arrows-transfer-up", label: "Migration or transfer", group: 7, Icon: IconArrowsTransferUp },
  { name: "ti-tools", label: "Overhaul or technical maintenance", group: 7, Icon: IconTools },
];

export const DEFAULT_TEMPLATE_ICON: TemplateIconName = "ti-rocket";

export const FallbackTemplateIcon = IconTemplate;

export function getTemplateIcon(name: string | null | undefined): ComponentType<IconProps> {
  const entry = TEMPLATE_ICONS.find((i) => i.name === name);
  return entry?.Icon ?? FallbackTemplateIcon;
}
