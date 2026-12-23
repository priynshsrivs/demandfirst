// Rule-based reading of a demand: product, size, colour, material and so on.
// Deterministic and offline. The product rule feeds the score; everything else
// is only used to explain a match and to fill in an order sheet.

export interface Attributes {
  product: string | null;
  /** products named only to turn them down: "not a hoodie" */
  refused: string[];
  /** a second product asked for in the same message, which is left out */
  also: string | null;
  category: string;
  sizes: string[];
  colours: string[];
  /** colours the message says it does not want */
  notColours: string[];
  materials: string[];
  customisation: string[];
  priceCeiling: number | null;
  campus: string | null;
}

const escape = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
/** product -> category and the words people use for it. A general campus shopping list, not only our pools. */
export const PRODUCTS: Record<string, [category: string, ...forms: string[]]> = {
  hoodie: [
    "Apparel",
    "hoodie",
    "hoodies",
    "hoody",
    "hooded sweatshirt",
    "sweatshirt",
    "sweat shirt",
    "hooded shirt",
    "pullover",
    "hooded",
    "hudi",
    "hodi",
    "hudie",
    "huddie",
  ],
  "t-shirt": [
    "Apparel",
    "t-shirt",
    "t-shirts",
    "tshirt",
    "tshirts",
    "t shirt",
    "tee",
    "tees",
    "tee shirt",
    "polo",
    "polo shirt",
  ],
  // "Sweatshirt" alone usually means a hoodie here. "Sweatshirt without a hood" is turned into this word first.
  crewneck: ["Apparel", "crewneck", "crew neck"],
  shirt: ["Apparel", "shirt", "shirts"],
  jacket: ["Apparel", "jacket", "jackets", "windcheater", "blazer", "raincoat"],
  "lab coat": ["Apparel", "lab coat", "lab coats", "labcoat", "apron"],
  jersey: ["Apparel", "jersey", "jerseys"],
  trousers: ["Apparel", "track pants", "trackpants", "joggers", "shorts", "trousers", "jeans"],
  cap: ["Apparel", "cap", "caps", "beanie"],
  footwear: ["Apparel", "shoes", "slippers", "sandals", "socks"],
  bottle: [
    "Drinkware",
    "bottle",
    "bottles",
    "water bottle",
    "flask",
    "flasks",
    "sipper",
    "thermos",
    "tumbler",
    "botal",
    "bottal",
  ],
  mug: ["Drinkware", "mug", "mugs", "coffee cup"],
  lunchbox: ["Kitchen", "lunchbox", "lunch box", "lunch boxes", "tiffin", "tiffin box", "dabba"],
  notebook: [
    "Stationery",
    "notebook",
    "notebooks",
    "note book",
    "note books",
    "register",
    "registers",
    "notepad",
    "journal",
    "copy",
    "copies",
  ],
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
  towel: ["Home", "towel", "towels"],
  // The last noun is what is asked for: a "keyboard cleaning kit" is no keyboard.
  accessory: [
    "Accessories",
    "kit",
    "stand",
    "strap",
    "strings",
    "drawstring",
    "brush",
    "cleaner",
    "holder",
    "replacement",
    "repair",
    "spare part",
    "wrist rest",
  ],
  "personal care": ["Home", "perfume", "sunscreen", "shampoo", "soap", "deodorant"],
  "bottle opener": ["Home", "opener", "bottle opener"],
};
const plural = (w: string) => (w.endsWith("s") ? w : /(?:x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`);
const FORMS = Object.entries(PRODUCTS)
  .flatMap(([product, [, ...forms]]) =>
    [...new Set(forms.flatMap((f) => [f, plural(f)]))].map((form) => ({
      product,
      form,
      re: new RegExp(`(?:^|[^a-z0-9])(${escape(form)})(?=$|[^a-z0-9])`, "g"),
    })),
  )
  .sort((a, b) => b.form.length - a.form.length);
/** Words short of a product name, where a near miss is usually another word: "straw" is no strap. */
const EXACT_ONLY = new Set(["accessory", "towel"]);
const SINGLE = new Map(
  FORMS.filter((f) => !/[\s-]/.test(f.form) && !EXACT_ONLY.has(f.product)).map((f) => [f.form, f.product]),
);
/** Real words one letter away from a product word. */
const NOT_TYPOS = new Set([
  "battle",
  "coffer",
  "covers",
  "cable",
  "table",
  "marked",
  "market",
  "posted",
  "paper",
  "cotton",
  "bottom",
  "casual",
]);

/** Damerau-Levenshtein distance, stopping at 2. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** One slip in a word of five letters or more, first letter right. */
function fuzzyProduct(word: string): string | null {
  if (word.length < 5 || NOT_TYPOS.has(word) || SINGLE.has(word)) return null;
  for (const [form, product] of SINGLE)
    if (form.length >= 5 && form[0] === word[0] && distance(word, form) <= 1) return product;
  return null;
}

const has = (text: string, phrase: string) => new RegExp(`(^|[^a-z0-9])${escape(phrase)}($|[^a-z0-9])`, "i").test(text);

interface Named {
  product: string;
  start: number;
  end: number;
}
/** The last product named in a phrase: "bottle opener keychain" is a keychain. */
function headOf(phrase: string): Named | null {
  let best: Named | null = null;
  for (const { product, form, re } of FORMS) {
    for (let m = re.exec(phrase); m; m = re.exec(phrase)) {
      const end = m.index + m[0].length,
        start = end - form.length;
      if (!best || end > best.end || (end === best.end && start < best.start)) best = { product, start, end };
    }
  }
  for (const m of phrase.matchAll(/[a-z]+/g)) {
    const end = m.index + m[0].length;
    if (best && end <= best.end) continue;
    const product = fuzzyProduct(m[0]);
    if (product) best = { product, start: m.index, end };
  }
  return best;
}

const PHRASES = /([,;:.!?()]|\b(?:for|with|to|that|which|like|on|in|from|so|and|but|ke liye|ke saath|ke andar)\b)/;
/** Words just before a product that turn it down: "I hate hoodies", "not a hoodie". Only articles may stand between, so "not too thick hoodie" still asks for one. */
const TURNED_DOWN =
  /(?:^|[^a-z])(?:hates?|dislikes?|except|instead of|rather than|other than|no|not|(?:do not|don't|dont|never|no longer|not) (?:want|need|like|wear|use|buy|wanting))\s+(?:(?:an?|the|any|another|more|vit|college|campus)\s+)*(?:\S+ (?:or|nor) (?:an?\s+)?)?$/;
/** "I have no hoodie" and "why not a hoodie" are wishes. */
const A_WISH = /\b(?:why not|(?:have|has|had|got|is|there's) no)\s+(?:\S+\s+)?$/;
/** The same in Hinglish, where it follows: "hoodie nahi chahiye". "Hoodie nahi hai", I have none, is a wish. */
const TURNED_DOWN_AFTER =
  /^\s*(?:(?:nahi|nahin|nhi)(?:\s+(?:chahiye|chaiye|chahie|lena|mangta)\b|\s*$)|(?:is |are )?not (?:needed|wanted|required)\b)/;
/** "Not a hoodie with a zip" turns down the zip. */
const QUALIFIED = /^(?:that|which|with|like|on|in|from)$/;

/**
 * Which product is asked for, and which are turned down? Reads phrase by phrase
 * and takes the head noun, so "cover for my keyboard" is a cover and "bottle of
 * sunscreen" is not a bottle. Product is null when no known one is asked for.
 */
function readProducts(text: string): Pick<Attributes, "product" | "refused" | "also"> {
  const t = text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\bbottles? of (?=[a-z])/g, "")
    .replace(/\bjust in case\b|\bcovers? (?=(?:my|your|our|the|up)\b)/g, "")
    .replace(/\b(screw|flip) (cap|top)\b/g, "lid")
    .replace(/\bsweat\s?shirts?\b(?=.*\b(?:without (?:an? )?hood|no hood|crew ?neck|round neck)\b)/g, "crewneck")
    .replace(/\b(?:crew ?neck|round neck) sweat\s?shirts?\b/g, "crewneck")
    .replace(/\b(?:looking for|interested in)\b/g, "wanting")
    .replace(/\banything but\b/g, "except");
  if (/\b(casio|piano|synth|61 keys|88 keys|music(al)? keyboard)\b/.test(t))
    return { product: "musical instrument", refused: [], also: null };
  const parts = t.split(PHRASES),
    refused: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const here: string[] = [];
    for (let rest = parts[i], hit = headOf(rest); hit; hit = headOf(rest)) {
      const before = rest.slice(0, hit.start),
        product = hit.product;
      // "with drawstrings" names a feature. Only "hoodie strings" asks for strings.
      if (product === "accessory" && i > 0) {
        rest = before;
        continue;
      }
      const no =
        !QUALIFIED.test(parts[i + 1] ?? "") &&
        ((TURNED_DOWN.test(before) && !A_WISH.test(before)) || TURNED_DOWN_AFTER.test(rest.slice(hit.end)));
      if (!no)
        return {
          product,
          refused: [...new Set([...refused, ...here])].filter((r) => r !== product),
          also: alsoNamed(t, product),
        };
      here.unshift(product);
      rest = before;
    }
    refused.push(...here);
  }
  return { product: null, refused: [...new Set(refused)], also: null };
}
export const detectProduct = (text: string) => readProducts(text).product;

/** "A hoodie and a bottle" asks twice. "Cover for my keyboard and mouse" does not. */
function alsoNamed(t: string, product: string): string | null {
  const [first, second] = t.split(/\b(?:and|aur|plus)\b|[&+]/);
  if (
    second === undefined ||
    /\b(?:for|with|to|that|which|like|on|in|from|so|ke liye|ke saath|ke andar)\b/.test(first) ||
    !first.split(PHRASES).some((p) => headOf(p)?.product === product)
  )
    return null;
  const other = headOf(second.split(PHRASES)[0])?.product;
  return other && other !== product ? other : null;
}

/** Why a message cannot be read at all, or null. The model and the word lists know Latin letters only. */
export function textProblem(text: string): string | null {
  const letters = text.match(/[\p{L}\p{M}]/gu)?.length ?? 0,
    latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (letters > 2 && latin * 2 < letters)
    return "We can only read English letters so far. Write it as you would in a chat, such as “mujhe hoodie chahiye”.";
  return letters < 3 ? "Write what you want in a few words." : null;
}

const COLOURS = [
  "navy",
  "black",
  "white",
  "maroon",
  "grey",
  "gray",
  "blue",
  "red",
  "green",
  "beige",
  "olive",
  "yellow",
  "pink",
  "brown",
  "silver",
];
/** "VIT in white letters" is the colour of the lettering, not of the hoodie. */
const LETTERING = new RegExp(
  `\\b(?:${COLOURS.join("|")})\\s+(?:(?:vit|college|campus|batch|department|embroidered|printed)\\s+)?(?:letters?|lettering|text|font|logo|print|embroidery|stitching)\\b`,
  "g",
);
/** "Not navy", "any colour except black", "navy nahi": colours a message turns down. */
const ANY_COLOUR = `(?:${COLOURS.join("|")})`;
const COLOUR_REFUSED = new RegExp(
  `\\b(?:not|no|except|without|other than|instead of|rather than|anything but)\\s+(?:(?:in|an?|the|any)\\s+)*${ANY_COLOUR}(?:\\s*(?:,|or|nor|and)\\s*${ANY_COLOUR})*\\b|\\b${ANY_COLOUR}\\s+(?:nahi|nahin|nhi)\\b`,
  "g",
);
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

const collect = (t: string, map: Record<string, string[]>) =>
  Object.entries(map)
    .filter(([, forms]) => forms.some((f) => has(t, f)))
    .map(([k]) => k);

/** The most someone will pay, read from phrases such as "under ₹800", "750 tak" or "budget 700". */
export function readPrice(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1");
  const m =
    t.match(
      /(?:under|below|max(?:imum)?|budget|upto|up to|within|less than|not above)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*(\d{2,6})\b/,
    ) ??
    t.match(/(?:₹|\brs\.?\s?|\binr\s?)(\d{2,6})\b/) ??
    t.match(/\b(\d{2,6})\s*(?:max|tak\b|ke andar|rupees|tops)/);
  return m ? Number(m[1]) : null;
}

export function extractAttributes(text: string, budget?: number | null): Attributes {
  const t = text.toLowerCase();
  const { product, refused, also } = readProducts(text);
  const category = product ? (PRODUCTS[product]?.[0] ?? "Other") : "Other",
    clothes = category === "Apparel";

  const sizes = new Set<string>();
  for (const m of text.matchAll(/\bsize\s*:?\s*(xxxl|xxl|xl|xs|s|m|l)\b/gi)) sizes.add(m[1].toUpperCase());
  // "1 L" is a litre, unless it is clothing
  for (const m of text.matchAll(/(?:^|[\s,(/])(XXXL|XXL|XL|XS|S|M|L)(?=$|[\s,.)/])/g))
    if (clothes || !/\d$/.test(text.slice(0, m.index))) sizes.add(m[1]);
  const plain = t.replace(/\bextra[\s-]*(large|small)\b/g, (_, w: string) => (w === "large" ? "xl" : "xs"));
  for (const [word, size] of [
    ["small", "S"],
    ["medium", "M"],
    ["large", "L"],
  ])
    if (product !== "bottle" && has(plain, word)) sizes.add(size);
  if (clothes) {
    for (const m of plain.matchAll(/(?:^|[\s,(/])(xxxl|xxl|xl|xs|[23]xl|[sml](?= size\b))(?=$|[\s,.)/])/g))
      sizes.add(m[1].replace("2x", "xx").replace("3x", "xxx").toUpperCase());
    for (const m of t.matchAll(/\bsize\s*:?\s*(\d{2})\b/g)) sizes.add(m[1]);
  } else
    for (const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s*(l|litre|liter|ltr|ml)\b/g))
      sizes.add(m[2] === "ml" ? `${m[1]} ml` : `${m[1]} L`);
  for (const m of t.matchAll(/\b(\d{2,4})\s*(?:-\s*)?pages?\b/g)) sizes.add(`${m[1]} pages`);
  for (const m of t.matchAll(/\b(a4|a5|b5)\b/g)) sizes.add(m[1].toUpperCase());
  for (const m of t.matchAll(/\b(\d{2,3})%/g)) sizes.add(`${m[1]}% layout`);

  const cloth = t
    .replace(LETTERING, " ")
    .replace(/\b(?:navy|dark) blue\b/g, "navy")
    .replace(/\bgray\b/g, "grey");

  const unwanted = (cloth.match(COLOUR_REFUSED) ?? []).join(" "),
    wanted = cloth.replace(COLOUR_REFUSED, " ");

  const written = readPrice(text);
  const limits = [budget, written].filter((n): n is number => !!n && n > 0);

  return {
    product,
    refused,
    also,
    category,
    sizes: [...sizes],
    colours: COLOURS.filter((c) => has(wanted, c)),
    notColours: COLOURS.filter((c) => has(unwanted, c)),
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
