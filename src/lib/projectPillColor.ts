// Deterministic project pill colors (bg + text) used across List & Board views.
// Honors a project's stored color when set; otherwise hashes the name to a
// curated palette aligned with the sidebar FolderInitial swatches.

const PALETTE: { bg: string; fg: string }[] = [
  { bg: "#fce7f3", fg: "#be185d" }, // pink
  { bg: "#d1fae5", fg: "#047857" }, // green
  { bg: "#dbeafe", fg: "#1d4ed8" }, // blue
  { bg: "#fef3c7", fg: "#b45309" }, // amber
  { bg: "#ede9fe", fg: "#6d28d9" }, // violet
  { bg: "#cffafe", fg: "#0e7490" }, // cyan
  { bg: "#fee2e2", fg: "#b91c1c" }, // red
  { bg: "#fae8ff", fg: "#a21caf" }, // fuchsia
  { bg: "#ecfccb", fg: "#4d7c0f" }, // lime
  { bg: "#ffedd5", fg: "#c2410c" }, // orange
];

const OVERRIDES: Record<string, { bg: string; fg: string }> = {
  "résiliations": { bg: "#fce7f3", fg: "#be185d" },
  "resiliations": { bg: "#fce7f3", fg: "#be185d" },
  "préparation": { bg: "#d1fae5", fg: "#047857" },
  "preparation": { bg: "#d1fae5", fg: "#047857" },
};

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.replace("#", "");
  if (m.length !== 6) return null;
  const n = parseInt(m, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

/** Lightens a hex color toward white by `amount` (0..1) for use as a pill bg. */
function tint(hex: string, amount = 0.85): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return "#f3f4f6";
  const r = Math.round(rgb.r + (255 - rgb.r) * amount);
  const g = Math.round(rgb.g + (255 - rgb.g) * amount);
  const b = Math.round(rgb.b + (255 - rgb.b) * amount);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getProjectPillColor(
  name: string | undefined | null,
  storedColor?: string | null
): { bg: string; fg: string } {
  const key = (name ?? "").trim().toLowerCase();
  if (key && OVERRIDES[key]) return OVERRIDES[key];
  if (storedColor && /^#?[0-9a-f]{6}$/i.test(storedColor.replace("#", ""))) {
    const fg = storedColor.startsWith("#") ? storedColor : `#${storedColor}`;
    return { bg: tint(fg, 0.85), fg };
  }
  if (!key) return { bg: "#f3f4f6", fg: "#6b7280" };
  return PALETTE[hashName(key) % PALETTE.length];
}
