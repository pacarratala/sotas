import orbitaskLogo from "@/assets/sotas-logo.png";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  children?: React.ReactNode;
}

export default function EmptyState({ title, description, icon: Icon, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 animate-empty-enter">
      <div className="relative mb-4 will-change-transform">
        {Icon ? (
          <div className="h-14 w-14 rounded-2xl bg-primary-soft/60 text-primary flex items-center justify-center motion-safe:animate-float motion-reduce:animate-none shadow-sm">
            <Icon className="h-7 w-7" strokeWidth={1.75} />
          </div>
        ) : (
          <img
            src={orbitaskLogo}
            alt="Sotas"
            className="h-14 w-14 logo-crisp motion-safe:animate-float motion-reduce:animate-none drop-shadow-lg"
          />
        )}
        <div className="absolute inset-0 h-14 w-14 rounded-2xl bg-primary/10 blur-xl motion-safe:animate-pulse-subtle motion-reduce:opacity-60" />
      </div>
      <h2 className="text-base font-semibold text-foreground mb-1">{title}</h2>
      {description && (
        <p className="text-sm text-muted-foreground max-w-sm mb-5 leading-relaxed">{description}</p>
      )}
      {children}
    </div>
  );
}
