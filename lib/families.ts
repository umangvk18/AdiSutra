// Client-safe grouping rules for analysis.
//
// Colors were typed free-hand (39 spellings for ~13 real colors: "Light blue"
// / "Light Blue", "Mehendi" / "Mehandi"...), so every saree also has a COLOR
// FAMILY. New sarees pick it from a list; older ones get it guessed from
// their color text by guessColorFamily() until someone sets it.
//
// Families as agreed with the owner: Red and Maroon separate; Orange on its
// own; Brown + Light Brown + Copper together; Black on its own; Grey +
// Charcoal together; Multi only for sarees with no single main color.

export const COLOR_FAMILIES = [
  "Blue",
  "Green",
  "Pink",
  "Purple",
  "Red",
  "Maroon",
  "Yellow",
  "Orange",
  "Brown",
  "White & Cream",
  "Black",
  "Grey",
  "Multi",
] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

export function isColorFamily(v: unknown): v is ColorFamily {
  return typeof v === "string" && (COLOR_FAMILIES as readonly string[]).includes(v);
}

// Checked in order -- first match wins (e.g. "maroon" before "red").
const COLOR_RULES: [RegExp, ColorFamily][] = [
  [/\+|&|multi|\band\b/i, "Multi"],
  [/maroon/i, "Maroon"],
  [/blue|navy|peacock/i, "Blue"],
  [/green|olive|mehe?n?di|mehandi|mehendi/i, "Green"],
  [/pink/i, "Pink"],
  [/purple|lavender|lilac|violet/i, "Purple"],
  [/red/i, "Red"],
  [/yellow|mustard/i, "Yellow"],
  [/orange/i, "Orange"],
  [/brown|copper|coffee|rust/i, "Brown"],
  [/cream|white|ivory|beige/i, "White & Cream"],
  [/black/i, "Black"],
  [/grey|gray|charcoal/i, "Grey"],
];

/** Best guess of a color family from free-typed color text; "" if unsure. */
export function guessColorFamily(color: string): ColorFamily | "" {
  const c = (color ?? "").trim();
  if (!c) return "";
  for (const [re, family] of COLOR_RULES) if (re.test(c)) return family;
  return "";
}

// Materials: only exact duplicates are merged -- different Tussars (Ghicha,
// Fusion, Georgette...) feel different and stay separate, as the owner asked.
const MATERIAL_ALIASES: Record<string, string> = {
  "tussar silk": "Tussar",
};

/** Material name for analysis: trims, ignores letter case, applies aliases. */
export function materialFamily(material: string): string {
  const m = (material ?? "").trim();
  if (!m) return "";
  const alias = MATERIAL_ALIASES[m.toLowerCase()];
  if (alias) return alias;
  return m.charAt(0).toUpperCase() + m.slice(1);
}
