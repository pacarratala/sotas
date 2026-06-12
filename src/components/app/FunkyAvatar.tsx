import { useMemo } from "react";

/* ---------- deterministic hash from string ---------- */
export function hashCode(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export const FRUIT_NAMES = [
  "Pomme", "Banane", "Mangue", "Fraise", "Kiwi", "Ananas", "Cerise", "Poire",
  "Carotte", "Brocoli", "Courgette", "Épinard", "Poivron", "Aubergine", "Poireau", "Artichaut",
];

export const EXPRESSION_NAMES = [
  "Happy", "Winking", "Surprised", "Cool", "Blushing", "Sleepy", "Tongue out", "Star eyes",
  "Skeptical", "Laughing", "Thinking", "Love eyes", "Smirk", "Dizzy", "Determined", "Cat mouth",
];

export const POSTURE_NAMES = [
  "Standing", "Celebrating", "Waving", "Hands on hips", "Jumping", "Leaning", "Crossed arms", "Dabbing",
  "Peace sign", "Sitting", "Flexing", "Pointing", "Dancing", "Running", "Shy", "Surfing",
];

export function getAvatarIndices(seed: string) {
  const h = hashCode(seed);
  return { fruitIdx: h % 16, exprIdx: (h >> 4) % 16, postureIdx: (h >> 8) % 16 };
}

/* ---------- 16 humanized fruit definitions ---------- */
const FRUITS = [
  // 1. Pomme (Apple)
  {
    body: "#DC2626", leafColor: "#15803D", bgHue: 5,
    shape: (cx: number, cy: number, r: number) =>
      `<circle cx="${cx - r * 0.28}" cy="${cy + r * 0.1}" r="${r * 0.68}" fill="currentColor"/>
       <circle cx="${cx + r * 0.28}" cy="${cy + r * 0.1}" r="${r * 0.68}" fill="currentColor"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx + r * 0.18}" cy="${cy - r * 0.6}" rx="${r * 0.25}" ry="${r * 0.1}" fill="LEAF" transform="rotate(20,${cx + r * 0.18},${cy - r * 0.6})"/>
       <line x1="${cx}" y1="${cy - r * 0.82}" x2="${cx}" y2="${cy - r * 0.48}" stroke="#7C5C3C" stroke-width="2" stroke-linecap="round"/>`,
  },
  // 2. Banane (Banana)
  {
    body: "#FDE047", leafColor: "#A16207", bgHue: 45,
    shape: (cx: number, cy: number, r: number) =>
      `<path d="M${cx - r * 0.5} ${cy + r * 0.6} Q${cx - r * 0.7} ${cy - r * 0.5} ${cx} ${cy - r * 0.7} Q${cx + r * 0.4} ${cy - r * 0.6} ${cx + r * 0.3} ${cy + r * 0.1} Q${cx + r * 0.1} ${cy + r * 0.5} ${cx - r * 0.2} ${cy + r * 0.65} Z" fill="currentColor"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<circle cx="${cx}" cy="${cy - r * 0.72}" r="${r * 0.08}" fill="LEAF"/>`,
  },
  // 3. Mangue (Mango)
  {
    body: "#F59E0B", leafColor: "#16A34A", bgHue: 40,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.08}" rx="${r * 0.7}" ry="${r * 0.9}" fill="currentColor" transform="rotate(-8,${cx},${cy})"/>
       <ellipse cx="${cx + r * 0.3}" cy="${cy - r * 0.2}" rx="${r * 0.15}" ry="${r * 0.25}" fill="#EF4444" opacity="0.25"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy - r * 0.78}" rx="${r * 0.12}" ry="${r * 0.15}" fill="LEAF"/>
       <line x1="${cx}" y1="${cy - r * 0.93}" x2="${cx}" y2="${cy - r * 0.68}" stroke="LEAF" stroke-width="1.5" stroke-linecap="round"/>`,
  },
  // 4. Fraise (Strawberry)
  {
    body: "#EF4444", leafColor: "#22C55E", bgHue: 0,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.12}" rx="${r * 0.72}" ry="${r * 0.95}" fill="currentColor"/>
       <circle cx="${cx - r * 0.2}" cy="${cy + r * 0.15}" r="1.2" fill="rgba(255,255,200,0.6)"/>
       <circle cx="${cx + r * 0.15}" cy="${cy + r * 0.35}" r="1" fill="rgba(255,255,200,0.5)"/>
       <circle cx="${cx - r * 0.1}" cy="${cy + r * 0.55}" r="1.1" fill="rgba(255,255,200,0.5)"/>
       <circle cx="${cx + r * 0.25}" cy="${cy - r * 0.05}" r="1" fill="rgba(255,255,200,0.4)"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.22}" cy="${cy - r * 0.72}" rx="${r * 0.2}" ry="${r * 0.15}" fill="LEAF" transform="rotate(-25,${cx - r * 0.22},${cy - r * 0.72})"/>
       <ellipse cx="${cx + r * 0.22}" cy="${cy - r * 0.72}" rx="${r * 0.2}" ry="${r * 0.15}" fill="LEAF" transform="rotate(25,${cx + r * 0.22},${cy - r * 0.72})"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.8}" rx="${r * 0.15}" ry="${r * 0.12}" fill="LEAF"/>`,
  },
  // 5. Kiwi
  {
    body: "#65A30D", leafColor: "#166534", bgHue: 90,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.05}" rx="${r * 0.78}" ry="${r * 0.82}" fill="currentColor"/>
       <ellipse cx="${cx}" cy="${cy + r * 0.05}" rx="${r * 0.55}" ry="${r * 0.58}" fill="#A3E635" opacity="0.5"/>
       <circle cx="${cx}" cy="${cy + r * 0.05}" r="${r * 0.12}" fill="rgba(255,255,255,0.3)"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy - r * 0.75}" rx="${r * 0.12}" ry="${r * 0.1}" fill="LEAF"/>`,
  },
  // 6. Ananas (Pineapple)
  {
    body: "#D97706", leafColor: "#16A34A", bgHue: 38,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.15}" rx="${r * 0.62}" ry="${r * 0.82}" fill="currentColor"/>
       <line x1="${cx - r * 0.35}" y1="${cy - r * 0.2}" x2="${cx + r * 0.35}" y2="${cy + r * 0.2}" stroke="rgba(0,0,0,0.1)" stroke-width="1"/>
       <line x1="${cx - r * 0.35}" y1="${cy + r * 0.1}" x2="${cx + r * 0.35}" y2="${cy + r * 0.5}" stroke="rgba(0,0,0,0.1)" stroke-width="1"/>
       <line x1="${cx - r * 0.35}" y1="${cy + r * 0.2}" x2="${cx + r * 0.35}" y2="${cy - r * 0.2}" stroke="rgba(0,0,0,0.1)" stroke-width="1"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.15}" cy="${cy - r * 0.72}" rx="${r * 0.12}" ry="${r * 0.25}" fill="LEAF" transform="rotate(-15,${cx - r * 0.15},${cy - r * 0.72})"/>
       <ellipse cx="${cx + r * 0.15}" cy="${cy - r * 0.72}" rx="${r * 0.12}" ry="${r * 0.25}" fill="LEAF" transform="rotate(15,${cx + r * 0.15},${cy - r * 0.72})"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.8}" rx="${r * 0.1}" ry="${r * 0.22}" fill="LEAF"/>`,
  },
  // 7. Cerise (Cherry)
  {
    body: "#E11D48", leafColor: "#15803D", bgHue: 345,
    shape: (cx: number, cy: number, r: number) =>
      `<circle cx="${cx - r * 0.35}" cy="${cy + r * 0.25}" r="${r * 0.52}" fill="currentColor"/>
       <circle cx="${cx + r * 0.35}" cy="${cy + r * 0.25}" r="${r * 0.52}" fill="currentColor"/>
       <circle cx="${cx - r * 0.2}" cy="${cy + r * 0.05}" r="${r * 0.1}" fill="rgba(255,255,255,0.2)"/>
       <circle cx="${cx + r * 0.5}" cy="${cy + r * 0.05}" r="${r * 0.08}" fill="rgba(255,255,255,0.2)"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<path d="M${cx - r * 0.35} ${cy - r * 0.25} Q${cx} ${cy - r * 1.1} ${cx + r * 0.35} ${cy - r * 0.25}" stroke="#7C5C3C" stroke-width="2" fill="none" stroke-linecap="round"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.85}" rx="${r * 0.15}" ry="${r * 0.08}" fill="LEAF"/>`,
  },
  // 8. Poire (Pear)
  {
    body: "#84CC16", leafColor: "#166534", bgHue: 80,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.3}" rx="${r * 0.75}" ry="${r * 0.65}" fill="currentColor"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.25}" rx="${r * 0.48}" ry="${r * 0.52}" fill="currentColor"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx + r * 0.15}" cy="${cy - r * 0.7}" rx="${r * 0.2}" ry="${r * 0.08}" fill="LEAF" transform="rotate(20,${cx + r * 0.15},${cy - r * 0.7})"/>
       <line x1="${cx}" y1="${cy - r * 0.9}" x2="${cx}" y2="${cy - r * 0.6}" stroke="#7C5C3C" stroke-width="1.5" stroke-linecap="round"/>`,
  },
  // 9. Carotte (Carrot)
  {
    body: "#F97316", leafColor: "#22C55E", bgHue: 25,
    shape: (cx: number, cy: number, r: number) =>
      `<path d="M${cx - r * 0.45} ${cy - r * 0.35} L${cx} ${cy + r * 1.0} L${cx + r * 0.45} ${cy - r * 0.35} Z" fill="currentColor" rx="4"/>
       <line x1="${cx - r * 0.15}" y1="${cy + r * 0.1}" x2="${cx + r * 0.15}" y2="${cy + r * 0.1}" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" stroke-linecap="round"/>
       <line x1="${cx - r * 0.1}" y1="${cy + r * 0.35}" x2="${cx + r * 0.1}" y2="${cy + r * 0.35}" stroke="rgba(255,255,255,0.15)" stroke-width="1.2" stroke-linecap="round"/>
       <line x1="${cx - r * 0.06}" y1="${cy + r * 0.58}" x2="${cx + r * 0.06}" y2="${cy + r * 0.58}" stroke="rgba(255,255,255,0.1)" stroke-width="1" stroke-linecap="round"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.2}" cy="${cy - r * 0.55}" rx="${r * 0.1}" ry="${r * 0.28}" fill="LEAF" transform="rotate(-20,${cx - r * 0.2},${cy - r * 0.55})"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.6}" rx="${r * 0.08}" ry="${r * 0.28}" fill="LEAF"/>
       <ellipse cx="${cx + r * 0.2}" cy="${cy - r * 0.55}" rx="${r * 0.1}" ry="${r * 0.28}" fill="LEAF" transform="rotate(20,${cx + r * 0.2},${cy - r * 0.55})"/>`,
  },
  // 10. Brocoli (Broccoli)
  {
    body: "#16A34A", leafColor: "#166534", bgHue: 140,
    shape: (cx: number, cy: number, r: number) =>
      `<circle cx="${cx - r * 0.35}" cy="${cy - r * 0.1}" r="${r * 0.42}" fill="currentColor"/>
       <circle cx="${cx + r * 0.35}" cy="${cy - r * 0.1}" r="${r * 0.42}" fill="currentColor"/>
       <circle cx="${cx}" cy="${cy - r * 0.25}" r="${r * 0.45}" fill="currentColor"/>
       <circle cx="${cx - r * 0.15}" cy="${cy + r * 0.15}" r="${r * 0.35}" fill="currentColor"/>
       <circle cx="${cx + r * 0.15}" cy="${cy + r * 0.15}" r="${r * 0.35}" fill="currentColor"/>
       <rect x="${cx - r * 0.12}" y="${cy + r * 0.35}" width="${r * 0.24}" height="${r * 0.55}" rx="${r * 0.06}" fill="#7C5C3C" opacity="0.6"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<circle cx="${cx}" cy="${cy - r * 0.55}" r="${r * 0.08}" fill="rgba(255,255,255,0.15)"/>
       <circle cx="${cx - r * 0.25}" cy="${cy - r * 0.3}" r="${r * 0.06}" fill="rgba(255,255,255,0.1)"/>`,
  },
  // 11. Courgette (Zucchini)
  {
    body: "#4D7C0F", leafColor: "#A3E635", bgHue: 100,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.05}" rx="${r * 0.48}" ry="${r * 0.92}" fill="currentColor" transform="rotate(-12,${cx},${cy})"/>
       <ellipse cx="${cx + r * 0.12}" cy="${cy - r * 0.15}" rx="${r * 0.08}" ry="${r * 0.3}" fill="rgba(255,255,255,0.08)" transform="rotate(-12,${cx},${cy})"/>
       <ellipse cx="${cx - r * 0.15}" cy="${cy + r * 0.2}" rx="${r * 0.06}" ry="${r * 0.15}" fill="rgba(255,255,255,0.06)" transform="rotate(-12,${cx},${cy})"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.08}" cy="${cy - r * 0.82}" rx="${r * 0.15}" ry="${r * 0.08}" fill="LEAF" transform="rotate(-25,${cx - r * 0.08},${cy - r * 0.82})"/>
       <circle cx="${cx + r * 0.05}" cy="${cy - r * 0.88}" r="${r * 0.06}" fill="LEAF"/>`,
  },
  // 12. Épinard (Spinach)
  {
    body: "#15803D", leafColor: "#86EFAC", bgHue: 150,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy - r * 0.1}" rx="${r * 0.72}" ry="${r * 0.55}" fill="currentColor" transform="rotate(-5,${cx},${cy})"/>
       <ellipse cx="${cx - r * 0.15}" cy="${cy + r * 0.3}" rx="${r * 0.55}" ry="${r * 0.45}" fill="currentColor" transform="rotate(8,${cx},${cy})"/>
       <path d="M${cx} ${cy - r * 0.55} Q${cx + r * 0.05} ${cy + r * 0.1} ${cx - r * 0.05} ${cy + r * 0.7}" stroke="rgba(255,255,255,0.12)" stroke-width="1.2" fill="none"/>
       <path d="M${cx - r * 0.3} ${cy - r * 0.1} Q${cx} ${cy + r * 0.05} ${cx + r * 0.25} ${cy - r * 0.15}" stroke="rgba(255,255,255,0.08)" stroke-width="1" fill="none"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<line x1="${cx}" y1="${cy + r * 0.7}" x2="${cx}" y2="${cy + r * 0.95}" stroke="#7C5C3C" stroke-width="2" stroke-linecap="round"/>`,
  },
  // 13. Poivron (Bell Pepper)
  {
    body: "#DC2626", leafColor: "#16A34A", bgHue: 10,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.25}" cy="${cy + r * 0.15}" rx="${r * 0.52}" ry="${r * 0.78}" fill="currentColor"/>
       <ellipse cx="${cx + r * 0.25}" cy="${cy + r * 0.15}" rx="${r * 0.52}" ry="${r * 0.78}" fill="currentColor"/>
       <ellipse cx="${cx}" cy="${cy + r * 0.15}" rx="${r * 0.3}" ry="${r * 0.8}" fill="currentColor"/>
       <ellipse cx="${cx + r * 0.15}" cy="${cy - r * 0.15}" rx="${r * 0.1}" ry="${r * 0.2}" fill="rgba(255,255,255,0.12)"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<rect x="${cx - r * 0.05}" y="${cy - r * 0.85}" width="${r * 0.1}" height="${r * 0.28}" rx="${r * 0.03}" fill="LEAF"/>
       <ellipse cx="${cx - r * 0.12}" cy="${cy - r * 0.6}" rx="${r * 0.12}" ry="${r * 0.06}" fill="LEAF" transform="rotate(-15,${cx - r * 0.12},${cy - r * 0.6})"/>
       <ellipse cx="${cx + r * 0.12}" cy="${cy - r * 0.6}" rx="${r * 0.12}" ry="${r * 0.06}" fill="LEAF" transform="rotate(15,${cx + r * 0.12},${cy - r * 0.6})"/>`,
  },
  // 14. Aubergine (Eggplant)
  {
    body: "#7C3AED", leafColor: "#22C55E", bgHue: 270,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.2}" rx="${r * 0.6}" ry="${r * 0.85}" fill="currentColor"/>
       <ellipse cx="${cx + r * 0.2}" cy="${cy - r * 0.1}" rx="${r * 0.08}" ry="${r * 0.18}" fill="rgba(255,255,255,0.1)"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.2}" cy="${cy - r * 0.55}" rx="${r * 0.22}" ry="${r * 0.1}" fill="LEAF" transform="rotate(-20,${cx - r * 0.2},${cy - r * 0.55})"/>
       <ellipse cx="${cx + r * 0.2}" cy="${cy - r * 0.55}" rx="${r * 0.22}" ry="${r * 0.1}" fill="LEAF" transform="rotate(20,${cx + r * 0.2},${cy - r * 0.55})"/>
       <rect x="${cx - r * 0.04}" y="${cy - r * 0.82}" width="${r * 0.08}" height="${r * 0.2}" rx="${r * 0.02}" fill="#7C5C3C"/>`,
  },
  // 15. Poireau (Leek)
  {
    body: "#F5F5DC", leafColor: "#4ADE80", bgHue: 120,
    shape: (cx: number, cy: number, r: number) =>
      `<rect x="${cx - r * 0.28}" y="${cy - r * 0.2}" width="${r * 0.56}" height="${r * 1.15}" rx="${r * 0.15}" fill="currentColor"/>
       <ellipse cx="${cx}" cy="${cy + r * 0.9}" rx="${r * 0.25}" ry="${r * 0.08}" fill="rgba(0,0,0,0.04)"/>
       <line x1="${cx - r * 0.08}" y1="${cy + r * 0.15}" x2="${cx + r * 0.08}" y2="${cy + r * 0.15}" stroke="rgba(0,0,0,0.05)" stroke-width="0.8"/>
       <line x1="${cx - r * 0.08}" y1="${cy + r * 0.4}" x2="${cx + r * 0.08}" y2="${cy + r * 0.4}" stroke="rgba(0,0,0,0.05)" stroke-width="0.8"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.25}" cy="${cy - r * 0.55}" rx="${r * 0.15}" ry="${r * 0.35}" fill="LEAF" transform="rotate(-20,${cx - r * 0.25},${cy - r * 0.55})"/>
       <ellipse cx="${cx + r * 0.25}" cy="${cy - r * 0.55}" rx="${r * 0.15}" ry="${r * 0.35}" fill="LEAF" transform="rotate(20,${cx + r * 0.25},${cy - r * 0.55})"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.65}" rx="${r * 0.12}" ry="${r * 0.3}" fill="LEAF"/>`,
  },
  // 16. Artichaut (Artichoke)
  {
    body: "#6B8E23", leafColor: "#556B2F", bgHue: 75,
    shape: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx}" cy="${cy + r * 0.15}" rx="${r * 0.7}" ry="${r * 0.8}" fill="currentColor"/>
       <ellipse cx="${cx - r * 0.2}" cy="${cy - r * 0.15}" rx="${r * 0.35}" ry="${r * 0.2}" fill="rgba(255,255,255,0.06)" transform="rotate(-10,${cx},${cy})"/>
       <ellipse cx="${cx + r * 0.15}" cy="${cy + r * 0.1}" rx="${r * 0.3}" ry="${r * 0.18}" fill="rgba(255,255,255,0.04)" transform="rotate(5,${cx},${cy})"/>
       <ellipse cx="${cx - r * 0.1}" cy="${cy + r * 0.35}" rx="${r * 0.28}" ry="${r * 0.15}" fill="rgba(255,255,255,0.03)"/>
       <path d="M${cx - r * 0.5} ${cy - r * 0.1} Q${cx - r * 0.3} ${cy + r * 0.05} ${cx - r * 0.5} ${cy + r * 0.2}" stroke="rgba(0,0,0,0.06)" stroke-width="0.8" fill="none"/>
       <path d="M${cx + r * 0.5} ${cy - r * 0.1} Q${cx + r * 0.3} ${cy + r * 0.05} ${cx + r * 0.5} ${cy + r * 0.2}" stroke="rgba(0,0,0,0.06)" stroke-width="0.8" fill="none"/>`,
    leaf: (cx: number, cy: number, r: number) =>
      `<ellipse cx="${cx - r * 0.15}" cy="${cy - r * 0.65}" rx="${r * 0.15}" ry="${r * 0.12}" fill="LEAF" transform="rotate(-15,${cx - r * 0.15},${cy - r * 0.65})"/>
       <ellipse cx="${cx + r * 0.15}" cy="${cy - r * 0.65}" rx="${r * 0.15}" ry="${r * 0.12}" fill="LEAF" transform="rotate(15,${cx + r * 0.15},${cy - r * 0.65})"/>
       <ellipse cx="${cx}" cy="${cy - r * 0.75}" rx="${r * 0.1}" ry="${r * 0.1}" fill="LEAF"/>
       <line x1="${cx}" y1="${cy - r * 0.92}" x2="${cx}" y2="${cy - r * 0.7}" stroke="#7C5C3C" stroke-width="1.5" stroke-linecap="round"/>`,
  },
];

/* ---------- 16 unique face expressions ---------- */
const EXPRESSIONS: Array<(cx: number, cy: number, r: number) => string> = [
  // 0 — happy smile
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.18} ${cy + r * 0.18} Q${cx} ${cy + r * 0.35} ${cx + r * 0.18} ${cy + r * 0.18}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 1 — winking
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <path d="M${cx + r * 0.14} ${cy - r * 0.05} L${cx + r * 0.3} ${cy - r * 0.05}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
     <path d="M${cx - r * 0.16} ${cy + r * 0.2} Q${cx} ${cy + r * 0.32} ${cx + r * 0.16} ${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 2 — surprised O mouth
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.08}" r="${r * 0.08}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.08}" r="${r * 0.08}" fill="#1a1a1a"/>
     <ellipse cx="${cx}" cy="${cy + r * 0.22}" rx="${r * 0.09}" ry="${r * 0.11}" fill="#1a1a1a"/>`,
  // 3 — sunglasses cool
  (cx, cy, r) =>
    `<rect x="${cx - r * 0.38}" y="${cy - r * 0.16}" width="${r * 0.28}" height="${r * 0.18}" rx="${r * 0.04}" fill="#1a1a1a"/>
     <rect x="${cx + r * 0.1}" y="${cy - r * 0.16}" width="${r * 0.28}" height="${r * 0.18}" rx="${r * 0.04}" fill="#1a1a1a"/>
     <line x1="${cx - r * 0.1}" y1="${cy - r * 0.07}" x2="${cx + r * 0.1}" y2="${cy - r * 0.07}" stroke="#1a1a1a" stroke-width="1.5"/>
     <path d="M${cx - r * 0.14} ${cy + r * 0.2} Q${cx} ${cy + r * 0.3} ${cx + r * 0.14} ${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 4 — blushing cheeks
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.06}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.06}" fill="#1a1a1a"/>
     <circle cx="${cx - r * 0.35}" cy="${cy + r * 0.12}" r="${r * 0.09}" fill="#FF6B6B" opacity="0.4"/>
     <circle cx="${cx + r * 0.35}" cy="${cy + r * 0.12}" r="${r * 0.09}" fill="#FF6B6B" opacity="0.4"/>
     <path d="M${cx - r * 0.1} ${cy + r * 0.2} Q${cx} ${cy + r * 0.28} ${cx + r * 0.1} ${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  // 5 — sleepy (closed eyes)
  (cx, cy, r) =>
    `<path d="M${cx - r * 0.3} ${cy - r * 0.05} L${cx - r * 0.14} ${cy - r * 0.05}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
     <path d="M${cx + r * 0.14} ${cy - r * 0.05} L${cx + r * 0.3} ${cy - r * 0.05}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
     <path d="M${cx - r * 0.08} ${cy + r * 0.22} Q${cx} ${cy + r * 0.28} ${cx + r * 0.08} ${cy + r * 0.22}" stroke="#1a1a1a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  // 6 — tongue out
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.15} ${cy + r * 0.18} Q${cx} ${cy + r * 0.32} ${cx + r * 0.15} ${cy + r * 0.18}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>
     <ellipse cx="${cx}" cy="${cy + r * 0.32}" rx="${r * 0.07}" ry="${r * 0.1}" fill="#F87171"/>`,
  // 7 — star eyes
  (cx, cy, r) =>
    `<text x="${cx - r * 0.24}" y="${cy + r * 0.02}" font-size="${r * 0.28}" text-anchor="middle" fill="#FBBF24">★</text>
     <text x="${cx + r * 0.24}" y="${cy + r * 0.02}" font-size="${r * 0.28}" text-anchor="middle" fill="#FBBF24">★</text>
     <path d="M${cx - r * 0.14} ${cy + r * 0.22} Q${cx} ${cy + r * 0.35} ${cx + r * 0.14} ${cy + r * 0.22}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 8 — skeptical (one eyebrow up)
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.02}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.08}" r="${r * 0.07}" fill="#1a1a1a"/>
     <line x1="${cx + r * 0.12}" y1="${cy - r * 0.22}" x2="${cx + r * 0.34}" y2="${cy - r * 0.28}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
     <path d="M${cx - r * 0.12} ${cy + r * 0.2} L${cx + r * 0.12} ${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>`,
  // 9 — laughing (closed eyes + open mouth)
  (cx, cy, r) =>
    `<path d="M${cx - r * 0.3} ${cy - r * 0.08} Q${cx - r * 0.22} ${cy - r * 0.15} ${cx - r * 0.14} ${cy - r * 0.08}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>
     <path d="M${cx + r * 0.14} ${cy - r * 0.08} Q${cx + r * 0.22} ${cy - r * 0.15} ${cx + r * 0.3} ${cy - r * 0.08}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>
     <ellipse cx="${cx}" cy="${cy + r * 0.22}" rx="${r * 0.15}" ry="${r * 0.12}" fill="#1a1a1a"/>`,
  // 10 — thinking (dot dot dot)
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx - r * 0.1}" cy="${cy + r * 0.22}" r="1.5" fill="#1a1a1a"/>
     <circle cx="${cx}" cy="${cy + r * 0.22}" r="1.5" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.1}" cy="${cy + r * 0.22}" r="1.5" fill="#1a1a1a"/>`,
  // 11 — love eyes (hearts)
  (cx, cy, r) =>
    `<text x="${cx - r * 0.24}" y="${cy + r * 0.02}" font-size="${r * 0.26}" text-anchor="middle" fill="#EF4444">♥</text>
     <text x="${cx + r * 0.24}" y="${cy + r * 0.02}" font-size="${r * 0.26}" text-anchor="middle" fill="#EF4444">♥</text>
     <path d="M${cx - r * 0.14} ${cy + r * 0.22} Q${cx} ${cy + r * 0.35} ${cx + r * 0.14} ${cy + r * 0.22}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 12 — smirk
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.05} ${cy + r * 0.2} Q${cx + r * 0.1} ${cy + r * 0.32} ${cx + r * 0.2} ${cy + r * 0.18}" stroke="#1a1a1a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // 13 — dizzy (spiral eyes)
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.1}" fill="none" stroke="#1a1a1a" stroke-width="1.5"/>
     <circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.04}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.1}" fill="none" stroke="#1a1a1a" stroke-width="1.5"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.04}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.1} ${cy + r * 0.25} Q${cx} ${cy + r * 0.18} ${cx + r * 0.1} ${cy + r * 0.25}" stroke="#1a1a1a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  // 14 — angry determined
  (cx, cy, r) =>
    `<line x1="${cx - r * 0.32}" y1="${cy - r * 0.16}" x2="${cx - r * 0.14}" y2="${cy - r * 0.1}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
     <line x1="${cx + r * 0.32}" y1="${cy - r * 0.16}" x2="${cx + r * 0.14}" y2="${cy - r * 0.1}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
     <circle cx="${cx - r * 0.22}" cy="${cy}" r="${r * 0.06}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy}" r="${r * 0.06}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.12} ${cy + r * 0.22} L${cx + r * 0.12} ${cy + r * 0.22}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 15 — cat mouth :3
  (cx, cy, r) =>
    `<circle cx="${cx - r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <circle cx="${cx + r * 0.22}" cy="${cy - r * 0.05}" r="${r * 0.07}" fill="#1a1a1a"/>
     <path d="M${cx - r * 0.15} ${cy + r * 0.18} Q${cx - r * 0.05} ${cy + r * 0.28} ${cx} ${cy + r * 0.18}" stroke="#1a1a1a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
     <path d="M${cx} ${cy + r * 0.18} Q${cx + r * 0.05} ${cy + r * 0.28} ${cx + r * 0.15} ${cy + r * 0.18}" stroke="#1a1a1a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
];

/* ---------- 16 unique postures (arms + legs combos) ---------- */
const POSTURES: Array<(cx: number, cy: number, r: number) => string> = [
  // 0 — neutral standing
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.05}" x2="${cx - r * 1.05}" y2="${cy - r * 0.1}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.05}" x2="${cx + r * 1.05}" y2="${cy - r * 0.1}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 1 — hands up celebration
  (cx, cy, r) => `
    <line x1="${cx - r * 0.7}" y1="${cy - r * 0.1}" x2="${cx - r * 1.0}" y2="${cy - r * 0.55}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.7}" y1="${cy - r * 0.1}" x2="${cx + r * 1.0}" y2="${cy - r * 0.55}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.25}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.25}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 2 — waving right hand
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.05}" x2="${cx - r * 1.0}" y2="${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy - r * 0.05}" x2="${cx + r * 1.05}" y2="${cy - r * 0.45}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 3 — hands on hips
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.1}" x2="${cx - r * 0.55}" y2="${cy + r * 0.5}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.1}" x2="${cx + r * 0.55}" y2="${cy + r * 0.5}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.2}" y1="${cy + r * 0.88}" x2="${cx - r * 0.3}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.2}" y1="${cy + r * 0.88}" x2="${cx + r * 0.3}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 4 — jumping (legs apart, arms up)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.65}" y1="${cy - r * 0.05}" x2="${cx - r * 0.95}" y2="${cy - r * 0.4}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.65}" y1="${cy - r * 0.05}" x2="${cx + r * 0.95}" y2="${cy - r * 0.4}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.15}" y1="${cy + r * 0.85}" x2="${cx - r * 0.4}" y2="${cy + r * 1.15}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.15}" y1="${cy + r * 0.85}" x2="${cx + r * 0.4}" y2="${cy + r * 1.15}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 5 — leaning left
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.1}" x2="${cx - r * 1.1}" y2="${cy + r * 0.05}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.05}" x2="${cx + r * 0.95}" y2="${cy + r * 0.3}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.2}" y1="${cy + r * 0.88}" x2="${cx - r * 0.15}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.2}" y1="${cy + r * 0.88}" x2="${cx + r * 0.25}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 6 — crossed arms (short inward)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.6}" y1="${cy + r * 0.15}" x2="${cx - r * 0.15}" y2="${cy + r * 0.3}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.6}" y1="${cy + r * 0.15}" x2="${cx + r * 0.15}" y2="${cy + r * 0.3}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 7 — dabbing
  (cx, cy, r) => `
    <line x1="${cx - r * 0.65}" y1="${cy - r * 0.1}" x2="${cx - r * 0.35}" y2="${cy - r * 0.45}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.7}" y1="${cy}" x2="${cx + r * 1.15}" y2="${cy - r * 0.2}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 8 — peace sign (one arm up)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.05}" x2="${cx - r * 1.0}" y2="${cy + r * 0.15}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy - r * 0.05}" x2="${cx + r * 0.98}" y2="${cy - r * 0.5}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.98}" y1="${cy - r * 0.5}" x2="${cx + r * 0.9}" y2="${cy - r * 0.65}" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.98}" y1="${cy - r * 0.5}" x2="${cx + r * 1.1}" y2="${cy - r * 0.65}" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 9 — sitting (legs bent forward)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.1}" x2="${cx - r * 1.0}" y2="${cy + r * 0.25}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.1}" x2="${cx + r * 1.0}" y2="${cy + r * 0.25}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.85}" x2="${cx - r * 0.42}" y2="${cy + r * 0.95}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx - r * 0.42}" y1="${cy + r * 0.95}" x2="${cx - r * 0.42}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.85}" x2="${cx + r * 0.42}" y2="${cy + r * 0.95}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.42}" y1="${cy + r * 0.95}" x2="${cx + r * 0.42}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 10 — flexing muscles
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy}" x2="${cx - r * 0.95}" y2="${cy - r * 0.35}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.95}" y1="${cy - r * 0.35}" x2="${cx - r * 0.75}" y2="${cy - r * 0.5}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy}" x2="${cx + r * 0.95}" y2="${cy - r * 0.35}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.95}" y1="${cy - r * 0.35}" x2="${cx + r * 0.75}" y2="${cy - r * 0.5}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.22}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 11 — pointing right
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.1}" x2="${cx - r * 1.0}" y2="${cy + r * 0.2}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.05}" x2="${cx + r * 1.15}" y2="${cy + r * 0.05}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.88}" x2="${cx - r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.88}" x2="${cx + r * 0.2}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 12 — dancing (opposite arm/leg)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.68}" y1="${cy}" x2="${cx - r * 1.0}" y2="${cy - r * 0.35}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.68}" y1="${cy + r * 0.1}" x2="${cx + r * 1.0}" y2="${cy + r * 0.25}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.15}" y1="${cy + r * 0.85}" x2="${cx - r * 0.38}" y2="${cy + r * 1.15}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.15}" y1="${cy + r * 0.85}" x2="${cx + r * 0.05}" y2="${cy + r * 1.18}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 13 — running
  (cx, cy, r) => `
    <line x1="${cx - r * 0.68}" y1="${cy + r * 0.05}" x2="${cx - r * 1.1}" y2="${cy - r * 0.15}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.68}" y1="${cy + r * 0.05}" x2="${cx + r * 0.45}" y2="${cy - r * 0.2}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.15}" y1="${cy + r * 0.85}" x2="${cx - r * 0.45}" y2="${cy + r * 1.1}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.15}" y1="${cy + r * 0.85}" x2="${cx + r * 0.42}" y2="${cy + r * 1.1}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 14 — shy (arms close together)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.55}" y1="${cy + r * 0.15}" x2="${cx - r * 0.1}" y2="${cy + r * 0.35}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.55}" y1="${cy + r * 0.15}" x2="${cx + r * 0.1}" y2="${cy + r * 0.35}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.12}" y1="${cy + r * 0.88}" x2="${cx - r * 0.12}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.12}" y1="${cy + r * 0.88}" x2="${cx + r * 0.12}" y2="${cy + r * 1.2}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
  // 15 — surfing (wide stance, arms out)
  (cx, cy, r) => `
    <line x1="${cx - r * 0.72}" y1="${cy + r * 0.05}" x2="${cx - r * 1.12}" y2="${cy + r * 0.05}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx + r * 0.72}" y1="${cy + r * 0.05}" x2="${cx + r * 1.12}" y2="${cy + r * 0.05}" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>
    <line x1="${cx - r * 0.18}" y1="${cy + r * 0.85}" x2="${cx - r * 0.45}" y2="${cy + r * 1.15}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="${cx + r * 0.18}" y1="${cy + r * 0.85}" x2="${cx + r * 0.45}" y2="${cy + r * 1.15}" stroke="#1a1a1a" stroke-width="2.5" stroke-linecap="round"/>`,
];

interface FunkyAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

export function FunkyAvatar({ seed, size = 28, className = "" }: FunkyAvatarProps) {
  const svg = useMemo(() => {
    const h = hashCode(seed);

    // Each fruit gets its own unique expression + posture (1:1:1 mapping)
    const fruitIdx = h % 16;
    const exprIdx = (h >> 4) % 16;
    const postureIdx = (h >> 8) % 16;

    const fruit = FRUITS[fruitIdx];
    const expression = EXPRESSIONS[exprIdx];
    const posture = POSTURES[postureIdx];

    const cx = 50;
    const cy = 46;
    const r = 28;

    const bodyShape = fruit.shape(cx, cy, r).replace(/currentColor/g, fruit.body);
    const leafShape = fruit.leaf(cx, cy, r).replace(/LEAF/g, fruit.leafColor);
    const face = expression(cx, cy, r);
    const pose = posture(cx, cy, r);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="50" fill="hsl(${fruit.bgHue},35%,90%)"/>
      ${pose}
      ${bodyShape}
      ${leafShape}
      ${face}
    </svg>`;
  }, [seed]);

  return (
    <div
      className={`rounded-full overflow-hidden shrink-0 ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
      aria-label="User avatar"
    />
  );
}
