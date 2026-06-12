/**
 * Single source of truth for rendering a user's name and initial in the UI.
 *
 * Rule: NEVER show the raw email handle (e.g. "pacarratala") as-is to the user.
 * Prefer the profile's `display_name` (set on the profiles table). Fall back to
 * Supabase user_metadata fields, then to a humanized version of the email
 * local-part. The raw email/handle is reserved for internal IDs and lookups.
 */

export interface UserDisplayInput {
  /** From the `profiles` table — the canonical display name. */
  profileDisplayName?: string | null;
  /** From auth user_metadata.display_name. */
  metadataDisplayName?: string | null;
  /** From auth user_metadata.full_name (OAuth providers). */
  metadataFullName?: string | null;
  /** Email — used ONLY to derive a humanized fallback, never shown raw. */
  email?: string | null;
}

/** Convert "pierre.carratala" / "paul_smith" / "pacarratala" → "Pierre Carratala" / "Paul Smith" / "Pacarratala". */
export function humanizeHandle(handle: string): string {
  const parts = handle
    .split(/[.\-_+]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

export function getUserDisplayName(input: UserDisplayInput): string {
  const candidates = [
    input.profileDisplayName,
    input.metadataDisplayName,
    input.metadataFullName,
  ];
  for (const c of candidates) {
    const v = (c ?? "").trim();
    if (v) return v;
  }
  // Last resort: humanize the email local-part. Never return the raw email.
  const email = (input.email ?? "").trim();
  if (email && email.includes("@")) {
    const handle = email.split("@")[0];
    const humanized = humanizeHandle(handle);
    if (humanized) return humanized;
  }
  return "User";
}

/** First-letter initial derived from the display name (uppercase, never "?@"). */
export function getUserInitial(name: string): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "?";
  return trimmed.charAt(0).toUpperCase();
}

/** Convenience reader for a Supabase auth user object. */
export function getDisplayNameFromAuthUser(
  user: { email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined,
  profileDisplayName?: string | null,
): string {
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  return getUserDisplayName({
    profileDisplayName,
    metadataDisplayName: typeof meta.display_name === "string" ? (meta.display_name as string) : null,
    metadataFullName: typeof meta.full_name === "string" ? (meta.full_name as string) : null,
    email: user?.email ?? null,
  });
}
