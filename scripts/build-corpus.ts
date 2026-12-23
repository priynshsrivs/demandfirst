// Generates the synthetic demand corpus. Every pool total in the app is counted
// from these rows; nothing is typed in by hand. Same seed, same corpus.
//   node scripts/build-corpus.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extractAttributes } from "../src/ai/attributes.ts";
import { DIM } from "../src/ai/minilm.ts";
import { buildProfile, type DemandVec } from "../src/ai/scoring.ts";
import { GUIDE_FLOOR } from "../src/data/catalog.ts";
import { asked, OFFERS } from "../src/data/order-sheet.ts";
import { judge } from "../src/data/risk.ts";
import { embedAll } from "./lib/embed-node.ts";
import { tsne } from "./lib/tsne.ts";

const SEED = 2027;
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
function shuffle<T>(xs: T[]) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

/** "{a|b}" picks one option, "[x]" keeps x half of the time. Both nest. */
function expand(src: string): string {
  let s = src;
  for (let guard = 0; guard < 200; guard++) {
    const m = s.match(/\{([^{}[\]]*)\}|\[([^{}[\]]*)\]/);
    if (!m) break;
    const out = m[1] !== undefined ? pick(m[1].split("|")) : rnd() < 0.5 ? m[2] : "";
    s = s.slice(0, m.index) + out + s.slice(m.index! + m[0].length);
  }
  return s;
}
const fill = (tpl: string, vars: Record<string, string>) => {
  let s = tpl;
  for (let i = 0; i < 4; i++) s = s.replace(/<(\w+)>/g, (_, k: string) => vars[k] ?? "");
  return s;
};

const PLACES = [
  "VIT Vellore",
  "VIT Chennai",
  "VIT-AP",
  "VIT Bhopal",
  "Chennai",
  "Bengaluru",
  "Hyderabad",
  "Pune",
  "Delhi",
  "Coimbatore",
] as const;
const CAMPUS: Record<string, string> = {
  "VIT Vellore": "{Vellore campus|VIT Vellore|main campus|men's hostel, Vellore}",
  "VIT Chennai": "{VIT Chennai|Chennai campus}",
  "VIT-AP": "{VIT-AP|AP campus}",
  "VIT Bhopal": "{VIT Bhopal|Bhopal campus}",
  Chennai: "{Chennai|Tambaram side}",
  Bengaluru: "{Bengaluru|Bangalore}",
  Hyderabad: "Hyderabad",
  Pune: "Pune",
  Delhi: "Delhi",
  Coimbatore: "Coimbatore",
};

const HOODIE = {
  P: "{hoodie|hoodie|hoodie|hoodie|hoodie|hoody|pullover hoodie|hooded sweatshirt|sweatshirt with a hood}",
  C: "{navy|navy|navy|navy|navy blue|dark blue|black|black|grey|maroon}",
  L: "{VIT logo|VIT logo|VIT embroidered|VIT on the chest|the college name|VIT in white letters|our batch year|the department name|VIT printed on the front}",
  S: "{size S|size M|size M|size L|size L|size XL|XL|XXL|M|L|medium|large|small}",
  G: "{CSE batch|ECE batch|mech batch|hostel block|robotics club|dance team|2027 batch|final years|first years|IEEE chapter|football team}",
};
const BOTTLE = {
  P: "{bottle|bottle|bottle|water bottle|water bottle|flask|thermos|sipper}",
  C: "{black|matte black|silver|navy|white|any dark colour}",
  L: "{VIT logo|campus logo|our club logo|my name engraved|roll number engraved|department name|laser engraving}",
  S: "{1 litre|1 L|1L|1 litre|750 ml|750ml or 1L}",
  M: "{steel|steel|stainless steel|SS 304|metal}",
};
const NOTE = {
  P: "{notebooks|notebooks|notebooks|long notebooks|ruled notebooks|registers|note books}",
  L: "{ruled|ruled|single line|lined|unruled|ruled with margins}",
  N: "{pack of 6|set of 6|6 pack|six of them|6 pieces|set of six}",
  G: "{200 pages|200 page|172 pages|180 pages|240 pages}",
  U: "{this semester|the semester|record work|lab records|class notes|assignments|six subjects|GATE prep|maths practice}",
};
const KEY = {
  P: "{mechanical keyboard|mechanical keyboard|mech keyboard|65% mechanical keyboard|65% keyboard}",
  W: "{brown switches|tactile switches|red switches|hot-swappable switches|quiet switches}",
  U: "{coding|the coding lab|programming all night|competitive programming|the project room|typing reports}",
};

const PRICE = [
  "{under|below|within|max|upto|up to} <r>",
  "budget <r>",
  "₹<r> max",
  "<r> max",
  "not above <r>",
  "under ₹<r>",
  "Rs <r> tops",
];
const PRICE_HI = ["<r> tak", "<r> ke andar", "budget <r> hai"];

const HOODIE_T = [
  "{Need|Want|Looking for|I'd buy|Would like} a <C> <P> with <L>, <S>[, <$>]",
  "<C> <P>, <L>, <S>[, <$>][, <@>]",
  "<C> <P> with <L>, <S>[, <$>]",
  "<P> for {our|the} <G> with <L>, <S>[, <$>]",
  "{Anyone else|Who else} {wants|up for} a {batch|VIT|college} <P>? {Count me in|I'm in|I want one}, <S>[, <$>]",
  "{thick|warm|heavy|proper|good quality} {cotton fleece|fleece|cotton|brushed fleece} <P> {for winter|for hostel nights|for 8 am classes|for the library AC|for the train home}, <S>[, <$>]",
  "<P> {like last year's|like the one the seniors got|same as the fest one} but <C>, <S>[, <$>]",
  "{batch of 2027|class of 2027|2027 batch} <P>, <C>, {unisex|regular fit|oversized|loose fit}, <S>[, <$>]",
  "{one|1} <P> {pls|please}, <C>, <L>, <S>[, <$>]",
  "{can we|could someone|let's} {get|order|make} <P> with <L>? {mine is|I need} <S>[, <$>]",
  "{warm|cosy|thick} {sweatshirt|pullover|fleece top} with a hood and <L>[, <C>], <S>[, <$>]",
  "<C> <P>, {no zip|with a zip|pullover style}, {front pocket|kangaroo pocket}, <L>, <S>",
  "{printed|embroidered} {VIT|college|campus} <P>[, <C>], <S>[, <$>][, <@>]",
  "{winter|December|semester} <P> for <@>, <S>, <C>[, <$>]",
];
const HOODIE_H = [
  "<P> {chahiye|chahiye yaar|lena hai}, <C> {colour|color} {mein|me}, <S>[, <$h>]",
  "{garam|achhi|mast} <P> chahiye <L> ke saath, <S>[, <$h>]",
  "bhai <C> <P> {milegi kya|banwa do}, <L>, <S>[, <$h>]",
  "{thand|sardi} ke liye <P>, <C>, <S>[, <$h>]",
  "<P> venum, <C>, <S>[, <$h>]",
];
const BOTTLE_T = [
  "{Need|Want|Looking for|Would like} a <S> <M> <P> with <L>[, <$>]",
  "<M> <P>, <S>, insulated[, <$>][, <@>]",
  "{Insulated|Vacuum insulated|Double wall} <P> that keeps {water|drinks} cold[, <S>][, <C>][, <$>]",
  "{Leak-proof|Leakproof|Spill-proof} <M> <P> for {the gym|labs|my bag|cricket practice|hostel|long classes}[, <S>][, <$>]",
  "<C> <M> <P>, <L>, <S>[, <$>]",
  "<P> for {our|the} {club|department|hostel floor|sports team|first years} with <L>[, <S>][, <$>]",
  "{Good|Proper|Sturdy} <M> <P>, {no plastic|not plastic|no smell}, <S>[, <$>]",
  "<S> insulated <P>, {wide mouth|straw lid|screw cap|loop handle}, <C>[, <$>]",
  "{Anyone|Who else} {ordering|wants} campus <P>s? {I need one|count me in}, <S>[, <$>]",
  "<P> with <L>, <M>, {keeps cold for 12 hours|hot and cold|vacuum insulated}[, <$>]",
];
const BOTTLE_H = [
  "<M> ki <P> chahiye, <S>, {leak na ho|thanda rakhe}[, <$h>]",
  "paani thanda rakhne wali <P>, <S>[, <$h>]",
  "<P> chahiye {gym|hostel|lab} ke liye, <M>[, <$h>]",
  "<P> venum, <M>, <S>[, <$h>]",
];
const NOTE_T = [
  "A4 <L> <P>, <N>[, <G>][, <$>]",
  "{Need|Want|Looking for} <P> for <U>, A4, <L>[, <N>][, <$>]",
  "<P>, <G>, <L>[, <N>][, <$>]",
  "{Bulk|Cheap|Good quality|Recycled paper} <P> for <U>, <N>[, <L>][, <$>]",
  "<N> A4 <P>, <G>[, <L>][, recycled paper][, <$>]",
  "<P> with {college logo cover|VIT cover|plain cover|hard cover|department cover}, <N>, <L>[, <$>]",
  "{Recycled|Eco-friendly|Thick} paper <P>, A4, <L>, <G>[, <$>]",
  "<P> for {our hostel floor|two of us|my section|first years}, <N>, A4[, <L>][, <$>]",
  "{Spiral|Stitched|Case bound} <P>, A4, <G>, <N>[, <L>][, <$>]",
  "{Anyone|Who else} {splitting|sharing} a bulk order of <P>? <N> for me, <L>[, <G>][, <$>]",
];
const NOTE_H = [
  "A4 {copies|notebooks} chahiye, <L>, <N>[, <$h>]",
  "{semester|record work} ke liye <P>, <G>, <N>[, <$h>]",
  "sasti <P> bulk mein, A4, <L>[, <G>][, <$h>]",
  "<P> venum, A4, <L>, <N>[, <$h>]",
];
const KEY_T = [
  "<P> with <W>[, for <U>][, <$>]",
  "{Compact|Small|Tenkeyless} <P> for <U>, <W>[, <$>]",
  "<P>, <W>, {wired|USB-C|wireless|RGB}[, <$>][, <@>]",
  "{Need|Want|Looking for} a <P> for <U>[, <W>][, <$>]",
  "{Student budget|Decent|Entry level} <P>, <W>[, <$>]",
];
const KEY_H = ["<U> ke liye <P> chahiye, <W>[, <$h>]"];

const TYPOS: Record<string, string[]> = {
  hoodie: ["hoddie", "hodie", "hoodi", "hooide", "hoodie"],
  sweatshirt: ["sweatshrt", "swetshirt"],
  embroidered: ["embroidred", "embriodered"],
  bottle: ["botle", "bottel", "bottle"],
  insulated: ["insulatd", "insualted"],
  stainless: ["stainles"],
  notebooks: ["noteboks", "notbooks", "notebooks"],
  ruled: ["ruld", "ruled"],
  recycled: ["recyled"],
  mechanical: ["mechanicl", "mechnical"],
  keyboard: ["keybord", "kyboard"],
  college: ["clg", "colege"],
  department: ["dept"],
  please: ["pls"],
};
function roughen(s: string) {
  let t = s
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,+/g, ",")
    .replace(/^[,\s]+|[,\s]+$/g, "");
  if (rnd() < 0.09) {
    const words = Object.keys(TYPOS).filter((w) => t.toLowerCase().includes(w));
    if (words.length) {
      const w = pick(words);
      t = t.replace(new RegExp(w, "i"), pick(TYPOS[w]));
    }
  }
  if (rnd() < 0.5) t = t.replace(/^[A-Z](?![A-Z0-9])/, (c) => c.toLowerCase());
  else t = t[0].toUpperCase() + t.slice(1);
  if (rnd() < 0.12) t = t.replace(/, /g, " ");
  return t;
}

interface PoolSpec {
  id: string;
  vars: Record<string, string>;
  en: string[];
  hi: string[];
  hiShare: number;
  limits: [number, number][];
  places: Record<string, number>;
  unverified: number;
  tooLow: number[];
  repeats: number;
  deposits: number;
}
const POOLS: PoolSpec[] = [
  {
    id: "vit-hoodie",
    vars: HOODIE,
    en: HOODIE_T,
    hi: HOODIE_H,
    hiShare: 0.16,
    limits: [
      [800, 170],
      [780, 30],
      [750, 120],
      [720, 20],
      [700, 100],
      [680, 20],
      [650, 40],
    ],
    places: { "VIT Vellore": 342, "VIT Chennai": 96, "VIT-AP": 38, "VIT Bhopal": 24 },
    unverified: 12,
    tooLow: [99, 150],
    repeats: 3,
    deposits: 52,
  },
  {
    id: "campus-bottles",
    vars: BOTTLE,
    en: BOTTLE_T,
    hi: BOTTLE_H,
    hiShare: 0.14,
    limits: [
      [450, 150],
      [430, 40],
      [420, 90],
      [400, 82],
      [380, 30],
      [350, 20],
    ],
    places: { "VIT Vellore": 168, "VIT Chennai": 104, Bengaluru: 82, Pune: 58 },
    unverified: 26,
    tooLow: [50, 60, 99],
    repeats: 5,
    deposits: 48,
  },
  {
    id: "bulk-notebooks",
    vars: NOTE,
    en: NOTE_T,
    hi: NOTE_H,
    hiShare: 0.14,
    limits: [
      [260, 230],
      [250, 170],
      [240, 130],
      [230, 70],
      [220, 40],
    ],
    places: { Chennai: 218, Hyderabad: 169, Bengaluru: 145, "VIT Vellore": 108 },
    unverified: 41,
    tooLow: [20, 30, 40],
    repeats: 6,
    deposits: 86,
  },
  {
    id: "lab-keyboards",
    vars: KEY,
    en: KEY_T,
    hi: KEY_H,
    hiShare: 0.1,
    limits: [
      [2400, 12],
      [2300, 5],
      [2200, 9],
      [2000, 7],
    ],
    places: { "VIT Vellore": 19, Bengaluru: 8, "VIT Chennai": 6 },
    unverified: 4,
    tooLow: [],
    repeats: 0,
    deposits: 4,
  },
];

// Demand with no pool yet. The lab should surface the first three groups on its own.
const LOOSE: string[] = [
  "Steel tiffin box with 3 compartments",
  "Leak-proof lunch box for hostel food",
  "Insulated lunchbox, keeps food hot till 1 pm",
  "Two tier steel lunch box with a bag",
  "tiffin box chahiye, steel, leak proof",
  "Lunch box with separate curry container",
  "Microwave safe lunch box, 3 compartments",
  "Stainless steel lunchbox, medium",
  "lunch box for carrying mess food",
  "Steel tiffin with clip lid",
  "Compact lunchbox that fits in a laptop bag",
  "3 layer tiffin carrier, steel",
  "Lunch box, leak proof lid, under 500",
  "steel lunchbox with spoon and fork",
  "Study lamp with USB charging",
  "Foldable LED desk lamp for the hostel",
  "Rechargeable study lamp, warm light",
  "Table lamp with adjustable brightness",
  "Clip-on study lamp for bunk bed",
  "LED study light, eye care, under 900",
  "study lamp chahiye, rechargeable wala",
  "Desk lamp with a phone holder",
  "Small reading lamp for late nights",
  "Study lamp with battery backup for power cuts",
  "Bright desk lamp for drawing sheets",
  "Canvas tote bag with club print",
  "Tote bags with our fest logo, cotton",
  "Cotton tote bag, department name",
  "Plain canvas tote for books",
  "Tote bag with zip, printed logo",
  "jute or canvas tote with VIT print",
  "Sturdy tote bag for library books",
  "Custom phone case with my photo printed",
  "Yoga mat, 6 mm, anti-slip",
  "Second-hand bicycle for the campus",
  "Tripod for shooting reels",
  "Chess set with a folding board",
  "Table tennis bats, pair",
  "Rubik's cube, 3x3, magnetic",
  "Travel neck pillow",
  "Laundry bag with a drawstring",
  "Mosquito net for a single cot",
  "Whiteboard markers, box of 10",
  "Skipping rope with bearings",
  "Desk organiser with drawers",
  "Blue light glasses, no power",
];

type Row = [pool: number, text: string, limit: number, place: number, phone: number, check: 0 | 1 | 2];
const evalTexts = new Set(
  readFileSync("data/eval-demands.tsv", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split("\t")[2].toLowerCase()),
);
const seen = new Set<string>();
let nextPhone = 1;

function makeText(p: PoolSpec, limit: number, place: string) {
  for (let i = 0; i < 400; i++) {
    const hi = rnd() < p.hiShare;
    const tpl = pick(hi ? p.hi : p.en);
    const vars: Record<string, string> = { ...p.vars, "@": CAMPUS[place] };
    const raw = tpl.replaceAll("<$>", pick(PRICE)).replaceAll("<$h>", pick(PRICE_HI)).replaceAll("<@>", CAMPUS[place]);
    const text = roughen(expand(fill(raw, { ...vars, r: String(limit) })));
    const k = text.toLowerCase();
    if (text.length < 14 || text.length > 118 || seen.has(k) || evalTexts.has(k)) continue;
    seen.add(k);
    return text;
  }
  throw new Error(`ran out of variety for ${p.id}`);
}

const rows: Row[] = [];
POOLS.forEach((p, pi) => {
  const verified = p.limits.flatMap(([v, n]) => Array<number>(n).fill(v));
  const places = Object.entries(p.places).flatMap(([name, n]) => Array<string>(n).fill(name));
  if (verified.length !== places.length) throw new Error(`${p.id}: ${verified.length} limits, ${places.length} places`);
  shuffle(verified);
  shuffle(places);
  const checks = shuffle(verified.map((_, i) => (i < p.deposits ? 1 : 0) as 0 | 1));
  const mine: Row[] = verified.map((limit, i) => [
    pi,
    makeText(p, limit, places[i]),
    limit,
    PLACES.indexOf(places[i] as never),
    nextPhone++,
    checks[i],
  ]);
  const donors = mine.filter((r) => r[5] === 0).slice(0, p.repeats);
  for (let i = 0; i < p.unverified; i++) {
    const pl = pick(places);
    const l = pick(verified);
    mine.push([pi, makeText(p, l, pl), l, PLACES.indexOf(pl as never), 0, 2]);
  }
  for (const l of p.tooLow) {
    const pl = pick(places);
    mine.push([pi, makeText(p, l, pl), l, PLACES.indexOf(pl as never), nextPhone++, 0]);
  }
  for (const d of donors) {
    const l = pick(verified);
    mine.push([pi, makeText(p, l, PLACES[d[3]]), l, d[3], d[4], 0]);
  }
  rows.push(...mine);
});
for (const t of LOOSE) {
  if (evalTexts.has(t.toLowerCase()) && !t.startsWith("Study lamp")) throw new Error(`eval overlap: ${t}`);
  rows.push([-1, t, 0, Math.floor(rnd() * 8), nextPhone++, 0]);
}
const clean = rows.filter((r) => !(r[0] === -1 && evalTexts.has(r[1].toLowerCase())));

writeFileSync(
  "src/data/corpus.json",
  JSON.stringify({
    note: "Synthetic demands generated by scripts/build-corpus.ts. No real person wrote these.",
    seed: SEED,
    places: PLACES,
    pools: POOLS.map((p) => p.id),
    rows: clean,
  }).replace(/\],\[/g, "],\n["),
);

// ---------- counts: every pool number in the app comes from here ----------
const summary = POOLS.map((p, k) => {
  const mine = clean.filter((r) => r[0] === k);
  const judged = judge(
    mine.map((r) => ({ phone: r[4], limit: r[2], verified: r[5] !== 2 })),
    GUIDE_FLOOR[p.id],
  );
  const good = mine.filter((_, i) => judged[i] === "verified");
  const count = <K extends string | number>(xs: K[]) => {
    const m = new Map<K, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m];
  };
  return {
    id: p.id,
    verified: good.length,
    otp: good.filter((r) => r[5] === 0).length,
    deposit: good.filter((r) => r[5] === 1).length,
    unverified: judged.filter((j) => j === "unverified").length,
    flagged: {
      repeatedPhone: judged.filter((j) => j === "repeated-phone").length,
      limitTooLow: judged.filter((j) => j === "limit-too-low").length,
    },
    limits: count(good.map((r) => r[2])).sort((a, b) => b[0] - a[0]),
    places: Object.fromEntries(count(good.map((r) => PLACES[r[3]] as string)).sort((a, b) => b[1] - a[1])),
    // what the order makes first, then what it does not, then the messages that do not say
    asks: OFFERS[p.id].map((o) => {
      const rank = (k: string) => (o.makes.includes(k) ? o.makes.indexOf(k) : k ? 50 : 99);
      return {
        kind: o.kind,
        rows: count(good.map((r) => asked(r[1], o.kind).join(" or "))).sort(
          (a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1],
        ),
      };
    }),
  };
});
writeFileSync("src/data/pool-counts.json", JSON.stringify(summary, null, 1) + "\n");
for (const s of summary) console.log(JSON.stringify(s));

// ---------- vectors, pool profiles, 2D map ----------
const vecs = await embedAll(clean.map((r) => r[1]));
const n = vecs.length,
  q = new Int8Array(n * DIM);
vecs.forEach((v, i) => {
  const top = Math.max(...v.map(Math.abs));
  for (let k = 0; k < DIM; k++) q[i * DIM + k] = Math.round((v[k] / top) * 127);
});
mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/corpus-vectors.i8", q);
const members: DemandVec[] = clean.map((r, i) => ({
  id: String(i),
  text: r[1],
  attrs: extractAttributes(r[1], r[2] || null),
  vec: vecs[i],
}));
const profiles = POOLS.map((p, k) =>
  buildProfile(
    p.id,
    members.filter((_, i) => clean[i][0] === k),
  ),
);
writeFileSync(
  "src/ai/profiles.json",
  JSON.stringify(profiles.map((p) => ({ ...p, centroid: Array.from(p.centroid, (x) => Math.round(x * 1e4) / 1e4) }))) +
    "\n",
);

console.time("t-SNE");
const xy = tsne(vecs, { perplexity: 38, iterations: 620, seed: SEED });
console.timeEnd("t-SNE");
writeFileSync(
  "src/data/map-points.json",
  JSON.stringify({
    note: "t-SNE of the corpus embeddings, 0 to 1000 on each axis. An approximate picture of a 384-dimensional space.",
    xy: xy.map((p) => p.map(Math.round)),
  }) + "\n",
);
console.log(
  "rows",
  clean.length,
  POOLS.map((p, i) => `${p.id}:${clean.filter((r) => r[0] === i).length}`).join(" "),
  "unpooled",
  clean.filter((r) => r[0] < 0).length,
);
