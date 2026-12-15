// Rule-based attribute extraction. Runs fully offline and is deterministic, so
// the "why these were grouped" explanation never depends on a network call.

export interface Attributes {
  product: string | null;
  category: string;
  sizes: string[];
  colours: string[];
  materials: string[];
  customisation: string[];
  priceCeiling: number | null;
  campus: string | null;
}

// canonical product -> surface forms
export const PRODUCT_SYNONYMS: Record<string, string[]> = {
  hoodie: ["hoodie", "hoodies", "hoody", "sweatshirt", "sweatshirts", "pullover", "hooded"],
  "t-shirt": ["t-shirt", "tshirt", "tee", "tees", "t-shirts"],
  bottle: ["bottle", "bottles", "flask", "sipper", "thermos", "tumbler"],
  notebook: ["notebook", "notebooks", "register", "registers", "notepad", "journal", "notebook set"],
  keyboard: ["keyboard", "keyboards", "keeb"],
  backpack: ["backpack", "bag", "rucksack"],
  "phone case": ["phone case", "phone cover", "mobile cover"],
  bicycle: ["cycle", "bicycle", "bike"],
  "yoga mat": ["yoga mat", "exercise mat"],
  mug: ["mug", "mugs", "coffee cup"],
  cap: ["cap", "caps", "baseball cap"],
  lamp: ["lamp", "study lamp", "desk lamp", "table lamp"],
};

const CATEGORY: Record<string, string> = {
  hoodie: "Apparel",
  "t-shirt": "Apparel",
  cap: "Apparel",
  bottle: "Drinkware",
  mug: "Drinkware",
  notebook: "Stationery",
  keyboard: "Electronics",
  backpack: "Accessories",
  "phone case": "Accessories",
  bicycle: "Mobility",
  "yoga mat": "Fitness",
  lamp: "Electronics",
};

const COLOURS = ["navy", "black", "white", "maroon", "grey", "gray", "blue", "red", "green", "beige", "olive", "yellow", "pink", "purple", "brown", "silver", "matte black"];
const MATERIALS: Record<string, string[]> = {
  cotton: ["cotton"],
  fleece: ["fleece", "fleece lined", "fleece-lined"],
  polyester: ["polyester", "poly"],
  "stainless steel": ["steel", "stainless", "stainless steel", "metal"],
  "recycled paper": ["recycled paper", "recycled"],
  paper: ["paper"],
  wool: ["wool", "woollen"],
  plastic: ["plastic", "abs"],
  bamboo: ["bamboo"],
};
const CUSTOM: Record<string, string[]> = {
  "embroidered logo": ["embroidered", "embroidery"],
  "printed logo": ["printed", "print", "screen print"],
  "campus logo": ["logo", "crest", "college name", "campus print", "vit printed"],
  engraving: ["engraved", "engraving", "laser"],
  "insulated": ["insulated", "vacuum", "keeps water cold", "thermos"],
  "leak-proof": ["leakproof", "leak-proof", "leak proof"],
  "hot-swappable": ["hot-swappable", "hot swappable", "hotswap"],
};
const CAMPUSES: [RegExp, string][] = [
  [/vit[\s-]*ap\b|amaravati/i, "VIT-AP"],
  [/vit[\s-]*chennai/i, "VIT Chennai"],
  [/vit[\s-]*bhopal|bhopal/i, "VIT Bhopal"],
  [/vit[\s-]*vellore|vellore|\bvit\b/i, "VIT Vellore"],
];

const has = (text: string, phrase: string) => new RegExp(`(^|[^a-z0-9])${phrase.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}($|[^a-z0-9])`, "i").test(text);

export function detectProduct(text: string): string | null {
  const t = text.toLowerCase();
  // multi-word synonyms first so "phone case" beats "case"
  const entries = Object.entries(PRODUCT_SYNONYMS).flatMap(([canon, forms]) => forms.map((f) => [canon, f] as const));
  entries.sort((a, b) => b[1].length - a[1].length);
  for (const [canon, form] of entries) if (has(t, form)) return canon;
  return null;
}

export function extractAttributes(text: string, budget?: number | null): Attributes {
  const t = text.toLowerCase();
  const product = detectProduct(text);

  const sizes = new Set<string>();
  for (const m of text.matchAll(/\bsize\s*(xxxl|xxl|xl|xs|s|m|l)\b/gi)) sizes.add(m[1].toUpperCase());
  for (const m of text.matchAll(/(?:^|[\s,(/])(XXXL|XXL|XL|XS|S|M|L)(?=$|[\s,.)/])/g)) sizes.add(m[1]);
  for (const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s*(l|litre|liter|ltr|ml)\b/g)) sizes.add(m[2] === "ml" ? `${m[1]}ml` : `${m[1]}L`);
  for (const m of t.matchAll(/\b(\d{2,4})\s*(?:-\s*)?pages?\b/g)) sizes.add(`${m[1]} pages`);
  for (const m of t.matchAll(/\b(a4|a5|b5)\b/g)) sizes.add(m[1].toUpperCase());
  for (const m of t.matchAll(/\b(\d{2,3})%/g)) sizes.add(`${m[1]}% layout`);

  const colours = COLOURS.filter((c) => has(t, c)).map((c) => (c === "gray" ? "grey" : c));
  const materials = Object.entries(MATERIALS).filter(([, forms]) => forms.some((f) => has(t, f))).map(([k]) => k);
  // "recycled paper" implies paper; keep the specific one
  const mats = materials.includes("recycled paper") ? materials.filter((m) => m !== "paper") : materials;
  const customisation = Object.entries(CUSTOM).filter(([, forms]) => forms.some((f) => has(t, f))).map(([k]) => k);

  let priceCeiling: number | null = budget && budget > 0 ? budget : null;
  const pm = t.match(/(?:under|below|max(?:imum)?|budget|upto|up to|within|less than)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/) ?? t.match(/(?:₹|rs\.?\s?|inr\s?)(\d[\d,]*)/);
  if (pm) {
    const n = Number(pm[1].replace(/,/g, ""));
    if (n > 0) priceCeiling = priceCeiling ? Math.min(priceCeiling, n) : n;
  }

  let campus: string | null = null;
  for (const [re, name] of CAMPUSES) if (re.test(text)) { campus = name; break; }

  return {
    product,
    category: product ? CATEGORY[product] ?? "Other" : "Other",
    sizes: [...sizes],
    colours: [...new Set(colours)],
    materials: mats,
    customisation,
    priceCeiling,
    campus,
  };
}

/** Flat list of comparable attribute tokens, used for overlap scoring and explanations. */
export function attributeTokens(a: Attributes): string[] {
  return [
    ...(a.product ? [`product:${a.product}`] : []),
    ...a.colours.map((c) => `colour:${c}`),
    ...a.materials.map((m) => `material:${m}`),
    ...a.customisation.map((c) => `custom:${c}`),
    ...(a.campus ? [`campus:${a.campus}`] : []),
  ];
}
