import { useNavigate, useLocation } from "react-router-dom";
import { ChevronDown, Inbox, CalendarDays, Calendar, CalendarRange } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const VIEWS = [
  { to: "/inbox", label: "Inbox", icon: Inbox },
  { to: "/today", label: "Today", icon: CalendarDays },
  { to: "/upcoming", label: "This Week", icon: Calendar, bucket: "this_week" },
  { to: "/upcoming", label: "Next Week", icon: CalendarRange, bucket: "next_week" },
] as const;

export function ViewSwitcher() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const current = VIEWS.find((v) => v.to === pathname) ?? VIEWS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-1 text-[15px] font-semibold text-primary hover:text-primary/80 transition-colors outline-none">
          {current.label}
          <ChevronDown className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        {VIEWS.map((view) => {
          const Icon = view.icon;
          const isActive = view.to === pathname && !("bucket" in view && view.bucket);
          return (
            <DropdownMenuItem
              key={view.label}
              onSelect={() => navigate(view.to)}
              className={cn("gap-2", isActive && "bg-accent")}
            >
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span>{view.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
