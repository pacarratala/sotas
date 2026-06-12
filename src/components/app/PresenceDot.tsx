import { cn } from "@/lib/utils";

/** Small green dot positioned bottom-right of an avatar. */
export function PresenceDot({
  online,
  size = "md",
  className,
}: {
  online: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  if (!online) return null;
  const dim = size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5";
  return (
    <span
      title="Online"
      className={cn(
        "absolute bottom-0 right-0 rounded-full bg-emerald-500 ring-2 ring-card",
        dim,
        className,
      )}
    />
  );
}
