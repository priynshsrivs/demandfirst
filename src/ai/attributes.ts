// Rule-based reading of a demand: product, size, colour, material and so on.
// Deterministic and offline. The product rule feeds the score; everything else
// is only used to explain a match and to fill in an order sheet.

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

/** product -> category and the words people use for it. A general campus shopping list, not only our pools. */
const PRODUCTS: Record<string, [category: string, ...forms: string[]]> = {
  hoodie: ["Apparel", "hoodie", "hoodies", "hoody", "hooded sweatshirt", "sweatshirt", "sweatshirts", "pullover", "hooded"],
  "t-shirt": ["Apparel", "t-shirt", "t-shirts", "tshirt", "tshirts", "t shirt", "tee", "tees", "polo"],
  jacket: ["Apparel", "jacket", "jackets", "windcheater", "blazer", "raincoat"],
  "lab coat": ["Apparel", "lab coat", "lab coats", "labcoat", "apron"],
  jersey: ["Apparel", "jersey", "jerseys"],
  trousers: ["Apparel", "track pants", "trackpants", "joggers", "shorts", "trousers", "jeans"],
  cap: ["Apparel", "cap", "caps", "beanie"],
  footwear: ["Apparel", "shoes", "slippers", "sandals", "socks"],
  bottle: ["Drinkware", "bottle", "bottles", "water bottle", "flask", "flasks", "sipper", "thermos", "tumbler"],
  mug: ["Drinkware", "mug", "mugs", "coffee cup"],
  lunchbox: ["Kitchen", "lunchbox", "lunch box", "lunch boxes", "tiffin", "tiffin box", "dabba"],
  notebook: ["Stationery", "notebook", "notebooks", "note book", "note books", "register", "registers", "notepad", "journal", "copy", "copies"],
  pen: ["Stationery", "pen", "pens", "pencil", "pencils", "marker", "markers"],
  calculator: ["Stationery", "calculator", "calculators"],
  "id holder": ["Accessories", "lanyard", "lanyards", "id card holder", "card holder"],
  keychain: ["Accessories", "keychain", "keychains", "key ring"],
  sticker: ["Accessories", "sticker", "stickers", "badge", "badges", "poster", "posters"],
  keyboard: ["Electronics", "keyboard", "keyboards", "keeb"],
  laptop: ["Electronics", "laptop", "laptops", "tablet"],
  mouse: ["Electronics", "mouse", "mousepad", "mouse pad"],
  audio: ["Electronics", "headphones", "earphones", "earbuds", "headset", "speaker"],
  charger: ["Electronics", "charger", "chargers", "power bank", "usb hub", "extension board"],
  lamp: ["Electronics", "lamp", "lamps", "study lamp", "desk lamp", "table lamp"],
  backpack: ["Accessories", "backpack", "backpacks", "bag", "bags", "rucksack"],
  tote: ["Accessories", "tote", "totes", "tote bag", "tote bags"],
  "phone case": ["Accessories", "phone case", "phone cover", "mobile cover", "cover", "case"],
  umbrella: ["Accessories", "umbrella", "umbrellas"],
  bicycle: ["Mobility", "bicycle", "cycle", "bike"],
  "yoga mat": ["Fitness", "yoga mat", "exercise mat"],
  "sports gear": ["Fitness", "cricket bat", "football", "dumbbells", "badminton racket", "skipping rope"],
  bedding: ["Home", "pillow", "bedsheet", "bedsheets", "blanket", "mattress", "mosquito net"],
  "personal care": ["Home", "perfume", "sunscreen", "shampoo", "soap", "deodorant"],
  "bottle opener": ["Home", "opener", "bottle opener"],
};
const FORMS = Object.entries(PRODUCTS)
  .flatMap(([product, [, ...forms]]) => forms.map((form) => ({ product, form })))
  .sort((a, b) => b.form.length - a.form.length);
const SINGLE = new Map(FORMS.filter((f) => !/[\s-]/.test(f.form)).map((f) => [f.form, f.product]));
/** Real words one letter away from a product word. */
const NOT_TYPOS = new Set(["battle", "coffer", "covers", "cable", "table", "marked", "market", "posted", "paper", "cotton", "bottom", "casual"]);

/** Damerau-Levenshtein distance, stopping at 2. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/** One slip in a word of five letters or more, first letter right. */
function fuzzyProduct(word: string): string | null {
  if (word.length < 5 || NOT_TYPOS.has(word) || SINGLE.has(word)) return null;
  for (const [form, product] of SINGLE) if (form.length >= 5 && form[0] === word[0] && distance(word, form) <= 1) return product;
  return null;
}

const escape = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
const has = (text: string, phrase: string) => new RegExp(`(^|[^a-z0-9])${escape(phrase)}($|[^a-z0-9])`, "i").test(text);

/** The last product named in a phrase: "bottle opener keychain" is a keychain. */
function headOf(phrase: string): string | null {
  let best: { end: number; len: number; product: string } | null = null;
  for (const { product, form } of FORMS) {
    const re = new RegExp(`(?:^|[^a-z0-9])(${escape(form)})(?=$|[^a-z0-9])`, "g");
    for (let m = re.exec(phrase); m; m = re.exec(phrase)) {
      const end = m.index + m[0].length;
      if (!best || end > best.end || (end === best.end && form.length > best.len)) best = { end, len: form.length, product };
    }
  }
  for (const m of phrase.matchAll(/[a-z]+/g)) {
    const end = m.index + m[0].length;
    if (best && end <= best.end) continue;
    const product = fuzzyProduct(m[0]);
    if (product) best = { end, len: m[0].length, product };
  }
  return best?.product ?? null;
}

/**
 * Which product is being asked for? Reads phrase by phrase and takes the head
 * noun, so "cover for my keyboard" is a cover and "bottle of sunscreen" is not
 * a bottle. Returns null when no known product is named.
 */
export function detectProduct(text: string): string | null {
  const t = text.toLowerCase().replace(/\bbottles? of (?=[a-z])/g, "").replace(/\b(screw|flip) (cap|top)\b/g, "lid");
  if (/\b(casio|piano|synth|61 keys|88 keys|music(al)? keyboard)\b/.test(t)) return "musical instrument";
  const phrases = t.split(/[,;:.!?()]|\b(?:for|with|to|that|which|like|on|in|from|so|and|but|ke liye|ke saath|ke andar)\b/);
  for (const p of phrases) {
    const product = headOf(p);
    if (product) return product;
  }
  return null;
}

const COLOURS = ["navy", "black", "white", "maroon", "grey", "gray", "blue", "red", "green", "beige", "olive", "yellow", "pink", "brown", "silver"];
const MATERIALS: Record<string, string[]> = {
  cotton: ["cotton"],
  fleece: ["fleece"],
  polyester: ["polyester"],
  "stainless steel": ["steel", "stainless", "metal", "ss 304"],
  "recycled paper": ["recycled paper", "recycled"],
  wool: ["wool", "woollen"],
  plastic: ["plastic"],
  bamboo: ["bamboo"],
};
const CUSTOM: Record<string, string[]> = {
  embroidery: ["embroidered", "embroidery"],
  print: ["printed", "print"],
  "campus logo": ["logo", "crest", "college name"],
  engraving: ["engraved", "engraving", "laser"],
  insulated: ["insulated", "vacuum", "double wall", "keeps cold", "hot and cold"],
  "leak-proof": ["leakproof", "leak-proof", "leak proof", "spill-proof"],
  ruled: ["ruled", "single line", "lined"],
  "hot-swappable": ["hot-swappable", "hot swappable"],
};
const CAMPUSES: [RegExp, string][] = [
  [/vit[\s-]*ap\b|\bap campus|amaravati/i, "VIT-AP"],
  [/vit[\s-]*chennai|chennai campus/i, "VIT Chennai"],
  [/bhopal/i, "VIT Bhopal"],
  [/vellore/i, "VIT Vellore"],
];

const collect = (t: string, map: Record<string, string[]>) => Object.entries(map).filter(([, forms]) => forms.some((f) => has(t, f))).map(([k]) => k);

/** The most someone will pay, read from phrases such as "under ₹800", "750 tak" or "budget 700". */
export function readPrice(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1");
  const m = t.match(/(?:under|below|max(?:imum)?|budget|upto|up to|within|less than|not above)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*(\d{2,6})\b/)
    ?? t.match(/(?:₹|\brs\.?\s?|\binr\s?)(\d{2,6})\b/)
    ?? t.match(/\b(\d{2,6})\s*(?:max|tak\b|ke andar|rupees|tops)/);
  return m ? Number(m[1]) : null;
}

export function extractAttributes(text: string, budget?: number | null): Attributes {
  const t = text.toLowerCase();
  const product = detectProduct(text);

  const sizes = new Set<string>();
  for (const m of text.matchAll(/\bsize\s*(xxxl|xxl|xl|xs|s|m|l)\b/gi)) sizes.add(m[1].toUpperCase());
  for (const m of text.matchAll(/(?:^|[\s,(/])(XXXL|XXL|XL|XS|S|M|L)(?=$|[\s,.)/])/g)) sizes.add(m[1]);
  for (const [word, size] of [["small", "S"], ["medium", "M"], ["large", "L"]]) if (product !== "bottle" && has(t, word)) sizes.add(size);
  for (const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s*(l|litre|liter|ltr|ml)\b/g)) sizes.add(m[2] === "ml" ? `${m[1]} ml` : `${m[1]} L`);
  for (const m of t.matchAll(/\b(\d{2,4})\s*(?:-\s*)?pages?\b/g)) sizes.add(`${m[1]} pages`);
  for (const m of t.matchAll(/\b(a4|a5|b5)\b/g)) sizes.add(m[1].toUpperCase());
  for (const m of t.matchAll(/\b(\d{2,3})%/g)) sizes.add(`${m[1]}% layout`);

  const written = readPrice(text);
  const limits = [budget, written].filter((n): n is number => !!n && n > 0);

  return {
    product,
    category: product ? PRODUCTS[product]?.[0] ?? "Other" : "Other",
    sizes: [...sizes],
    colours: [...new Set(COLOURS.filter((c) => has(t, c)).map((c) => (c === "gray" ? "grey" : c)))],
    materials: collect(t, MATERIALS),
    customisation: collect(t, CUSTOM),
    priceCeiling: limits.length ? Math.min(...limits) : null,
    campus: CAMPUSES.find(([re]) => re.test(text))?.[1] ?? null,
  };
}

/** Comparable tokens for overlap and explanations. */
export function attributeTokens(a: Attributes): string[] {
  return [
    ...(a.product ? [`product:${a.product}`] : []),
    ...a.sizes.map((s) => `size:${s}`),
    ...a.colours.map((c) => `colour:${c}`),
    ...a.materials.map((m) => `material:${m}`),
    ...a.customisation.map((c) => `detail:${c}`),
    ...(a.campus ? [`campus:${a.campus}`] : []),
  ];
}
