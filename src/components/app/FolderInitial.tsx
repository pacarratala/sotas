import { cn } from "@/lib/utils";

const PASTEL_BGS = [
  "rgba(196, 181, 253, 0.25)",
  "rgba(249, 168, 212, 0.25)",
  "rgba(134, 239, 172, 0.25)",
  "rgba(165, 243, 252, 0.25)",
  "rgba(253, 186, 116, 0.25)",
  "rgba(147, 197, 253, 0.25)",
  "rgba(252, 165, 165, 0.25)",
];

function hashName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Universal folder (level-2) icon: rounded square with first-letter initial.
 * Size is always h-5 w-5 (20px) with 11px text — use this everywhere a folder
 * icon appears to guarantee visual consistency.
 */
export function FolderInitial({
  name,
  active = false,
  className,
}: {
  name: string;
  active?: boolean;
  className?: string;
}) {
  const letter = (name?.[0] ?? "?").toUpperCase();
  const bg = PASTEL_BGS[hashName(name) % PASTEL_BGS.length];
  return (
    <span
      className={cn(
        "inline-flex h-5 w-5 items-center justify-center rounded-[5px] text-[11px] font-semibold shrink-0 leading-none",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground",
        className
      )}
      style={active ? undefined : { backgroundColor: bg }}
    >
      {letter}
    </span>
  );
}
