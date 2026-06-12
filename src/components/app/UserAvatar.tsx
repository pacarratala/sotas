import { FunkyAvatar } from "./FunkyAvatar";
import { useSettings } from "@/hooks/useSettings";

interface UserAvatarProps {
  seed: string;
  /** Display name used for initials when funky avatars are off. Falls back to seed if omitted. */
  displayName?: string;
  size?: number;
  className?: string;
}

export function UserAvatar({ seed, displayName, size = 28, className = "" }: UserAvatarProps) {
  const { funkyAvatars } = useSettings();
  const safeSeed = seed?.trim() || "";

  if (funkyAvatars && safeSeed) {
    return <FunkyAvatar seed={safeSeed} size={size} className={className} />;
  }

  // Use displayName for initials if available, otherwise fall back to seed
  const nameSource = displayName?.trim() || safeSeed;

  // Take the first letter of the first name only
  const firstLetter = nameSource
    ? nameSource
        .split(/[\s@._-]+/)
        .filter(Boolean)
        .slice(0, 1)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "?";

  return (
    <div
      className={`rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-label="User avatar"
    >
      {firstLetter}
    </div>
  );
}
