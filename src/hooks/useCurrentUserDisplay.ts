import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { getDisplayNameFromAuthUser, getUserInitial } from "@/lib/userDisplay";

/**
 * Canonical hook to render the CURRENT logged-in user anywhere in the app.
 * Combines `useAuth` (auth user + metadata) with `useProfile` (profiles.display_name)
 * and returns the resolved display name + initial. Use this instead of reading
 * user.email or user.user_metadata directly in views.
 */
export function useCurrentUserDisplay() {
  const { user } = useAuth();
  const { displayName: profileDisplayName, avatarSeed } = useProfile(user?.id);
  const displayName = getDisplayNameFromAuthUser(user, profileDisplayName);
  const initial = getUserInitial(displayName);
  return {
    user,
    displayName,
    initial,
    avatarSeed: avatarSeed ?? user?.email ?? "user",
  };
}
