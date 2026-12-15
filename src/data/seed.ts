import { extractAttributes } from "@/lib/attributes";
import type { Activity, Demand, DemoState, Maker, Pool, Quote } from "./types";

export const STATE_VERSION = 3;

const H = 3_600_000;
const D = 24 * H;

export const PLACES = {
  "VIT Vellore": { city: "Vellore", lat: 12.9692, lng: 79.1559 },
  "VIT Chennai": { city: "Chennai", lat: 12.8406, lng: 80.1534 },
  "VIT-AP": { city: "Amaravati", lat: 16.4963, lng: 80.4999 },
  "VIT Bhopal": { city: "Bhopal", lat: 23.0776, lng: 76.8513 },
  Chennai: { city: "Chennai", lat: 13.0827, lng: 80.2707 },
  Bengaluru: { city: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  Hyderabad: { city: "Hyderabad", lat: 17.385, lng: 78.4867 },
  Pune: { city: "Pune", lat: 18.5204, lng: 73.8567 },
  Delhi: { city: "Delhi", lat: 28.6139, lng: 77.209 },
  Coimbatore: { city: "Coimbatore", lat: 11.0168, lng: 76.9558 },
} as const;
export type PlaceName = keyof typeof PLACES;
export const PLACE_NAMES = Object.keys(PLACES) as PlaceName[];

const loc = (name: PlaceName, buyers: number) => ({ name, ...PLACES[name], buyers });

function pools(now: number): Pool[] {
  return [
    {
      id: "vit-hoodie",
      title: "VIT custom batch hoodie",
      product: "hoodie",
      category: "Apparel",
      summary: "Heavyweight cotton-fleece hoodie with an embroidered VIT crest. Navy as the base colour, sizes S to XXL as variants.",
      icon: "shirt",
      targetQty: 400,
      buyers: 500,
      units: 500,
      maxPrice: 800,
      deadline: now + 2 * D + 5 * H + 17 * 60_000,
      createdAt: now - 9 * D,
      status: "bidding",
      tiers: [
        { qty: 100, price: 780 },
        { qty: 250, price: 700 },
        { qty: 400, price: 640 },
        { qty: 500, price: 610 },
        { qty: 750, price: 585 },
      ],
      locations: [loc("VIT Vellore", 342), loc("VIT Chennai", 96), loc("VIT-AP", 38), loc("VIT Bhopal", 24)],
      verification: { otp: 431, deposit: 52, unverified: 12, flagged: 5 },
      awardedQuoteId: null,
      awardedAt: null,
      paidUnits: 0,
    },
    {
      id: "campus-bottles",
      title: "Insulated campus steel bottle, 1 L",
      product: "bottle",
      category: "Drinkware",
      summary: "Double-wall vacuum-insulated 1 L stainless steel bottle with a laser-engraved campus logo. Leak-proof lid.",
      icon: "bottle",
      targetQty: 600,
      buyers: 412,
      units: 412,
      maxPrice: 450,
      deadline: now + 4 * D + 11 * H,
      createdAt: now - 6 * D,
      status: "pooling",
      tiers: [
        { qty: 200, price: 440 },
        { qty: 400, price: 405 },
        { qty: 600, price: 385 },
        { qty: 900, price: 369 },
      ],
      locations: [loc("VIT Vellore", 168), loc("VIT Chennai", 104), loc("Bengaluru", 82), loc("Pune", 58)],
      verification: { otp: 330, deposit: 48, unverified: 26, flagged: 8 },
      awardedQuoteId: null,
      awardedAt: null,
      paidUnits: 0,
    },
    {
      id: "bulk-notebooks",
      title: "A4 ruled notebooks, set of 6",
      product: "notebook",
      category: "Stationery",
      summary: "Six 200-page A4 ruled notebooks on recycled paper, sold as a semester set. Optional college cover print.",
      icon: "notebook",
      targetQty: 1500,
      buyers: 1180,
      units: 1180,
      maxPrice: 260,
      deadline: now + 6 * D + 2 * H,
      createdAt: now - 5 * D,
      status: "pooling",
      tiers: [
        { qty: 500, price: 248 },
        { qty: 1000, price: 229 },
        { qty: 1500, price: 214 },
        { qty: 2500, price: 199 },
      ],
      locations: [loc("Chennai", 402), loc("Hyderabad", 311), loc("Bengaluru", 268), loc("VIT Vellore", 199)],
      verification: { otp: 902, deposit: 160, unverified: 98, flagged: 20 },
      awardedQuoteId: null,
      awardedAt: null,
      paidUnits: 0,
    },
    {
      id: "lab-keyboards",
      title: "65% mechanical keyboard for coding labs",
      product: "keyboard",
      category: "Electronics",
      summary: "Compact 65% hot-swappable mechanical keyboard with tactile switches. Just started pooling, no bids yet.",
      icon: "keyboard",
      targetQty: 150,
      buyers: 37,
      units: 37,
      maxPrice: 2400,
      deadline: now + 12 * D,
      createdAt: now - 1 * D,
      status: "pooling",
      tiers: [
        { qty: 50, price: 2390 },
        { qty: 100, price: 2240 },
        { qty: 150, price: 2150 },
      ],
      locations: [loc("VIT Vellore", 21), loc("Bengaluru", 9), loc("VIT Chennai", 7)],
      verification: { otp: 29, deposit: 4, unverified: 4, flagged: 0 },
      awardedQuoteId: null,
      awardedAt: null,
      paidUnits: 0,
    },
    {
      id: "riviera-tees",
      title: "Riviera fest tees (delivered)",
      product: "t-shirt",
      category: "Apparel",
      summary: "Pilot pool. 1,200 fest t-shirts, awarded at ₹289 against a ₹349 ceiling and delivered in 11 days.",
      icon: "shirt",
      targetQty: 1000,
      buyers: 1200,
      units: 1200,
      maxPrice: 349,
      deadline: now - 78 * D,
      createdAt: now - 92 * D,
      status: "delivered",
      tiers: [
        { qty: 500, price: 329 },
        { qty: 1000, price: 299 },
        { qty: 1200, price: 289 },
      ],
      locations: [loc("VIT Vellore", 1200)],
      verification: { otp: 1104, deposit: 96, unverified: 0, flagged: 0 },
      awardedQuoteId: "q-tees",
      awardedAt: now - 78 * D,
      paidUnits: 1200,
    },
  ];
}

const makers: Maker[] = [
  { id: "m-tiruppur", name: "Tiruppur Knit Co.", city: "Tiruppur", rating: 4.6, completedOrders: 214, verified: true, plan: "pro", floors: { "vit-hoodie": 598 } },
  { id: "m-ludhiana", name: "Ludhiana Woollens", city: "Ludhiana", rating: 4.8, completedOrders: 388, verified: true, plan: "pro", floors: { "vit-hoodie": 700 } },
  { id: "m-erode", name: "Erode Apparel Works", city: "Erode", rating: 4.7, completedOrders: 156, verified: true, plan: "free", floors: { "vit-hoodie": 635 } },
  { id: "m-rajkot", name: "Rajkot Steelware", city: "Rajkot", rating: 4.4, completedOrders: 97, verified: true, plan: "free", floors: { "campus-bottles": 372 } },
  { id: "m-cbe", name: "Coimbatore Thermoware", city: "Coimbatore", rating: 4.7, completedOrders: 140, verified: true, plan: "pro", floors: { "campus-bottles": 380 } },
  { id: "m-sivakasi", name: "Sivakasi Paper Mills", city: "Sivakasi", rating: 4.5, completedOrders: 520, verified: true, plan: "pro", floors: { "bulk-notebooks": 205 } },
  { id: "m-deccan", name: "Deccan Stationers", city: "Hyderabad", rating: 4.8, completedOrders: 233, verified: true, plan: "free", floors: { "bulk-notebooks": 220 } },
  { id: "m-kolkata", name: "Kolkata Binding House", city: "Kolkata", rating: 4.3, completedOrders: 61, verified: true, plan: "free", floors: { "bulk-notebooks": 230 } },
  { id: "m-you", name: "Kanchi Contract Manufacturing", city: "Kanchipuram", rating: 4.5, completedOrders: 72, verified: true, plan: "free" },
];

function quotes(now: number): Quote[] {
  const q = (id: string, poolId: string, makerId: string, price: number, deliveryDays: number, note: string, ago: number, start?: number): Quote => ({
    id, poolId, makerId, price, deliveryDays, note, createdAt: now - ago,
    history: start ? [{ price: start, at: now - ago - 20 * H }, { price, at: now - ago }] : [{ price, at: now - ago }],
  });
  return [
    q("q-ludhiana", "vit-hoodie", "m-ludhiana", 720, 12, "360 GSM brushed fleece, embroidery included.", 30 * H),
    q("q-tiruppur", "vit-hoodie", "m-tiruppur", 610, 16, "320 GSM cotton-fleece, 9 cm embroidered crest, size-wise packing per campus.", 5 * H, 655),
    q("q-erode", "vit-hoodie", "m-erode", 650, 14, "330 GSM, embroidery and individual poly bags.", 14 * H, 690),
    q("q-rajkot", "campus-bottles", "m-rajkot", 389, 10, "SS 304, laser engraving, 12 h cold retention.", 20 * H),
    q("q-cbe", "campus-bottles", "m-cbe", 402, 8, "SS 304 with powder coat, 24 h cold retention.", 9 * H),
    q("q-sivakasi", "bulk-notebooks", "m-sivakasi", 214, 9, "70 GSM recycled paper, case binding.", 26 * H, 226),
    q("q-deccan", "bulk-notebooks", "m-deccan", 229, 6, "75 GSM, cover print included.", 12 * H),
    q("q-kolkata", "bulk-notebooks", "m-kolkata", 238, 11, "68 GSM, stitched binding.", 40 * H),
    { id: "q-tees", poolId: "riviera-tees", makerId: "m-tiruppur", price: 289, deliveryDays: 11, note: "180 GSM combed cotton, 2-colour print.", createdAt: now - 80 * D, history: [{ price: 289, at: now - 80 * D }] },
  ];
}

// Representative raw demands. Pools hold aggregate counts; these are the texts the
// clustering lab and "why grouped" explanations work on.
const RAW: [string | null, string, number, number, PlaceName][] = [
  ["vit-hoodie", "Need a navy hoodie with VIT logo embroidered, size L, under 800", 800, 1, "VIT Vellore"],
  ["vit-hoodie", "VIT Vellore batch sweatshirt, hooded, black or navy, cotton fleece, M", 750, 1, "VIT Vellore"],
  ["vit-hoodie", "Custom hoodie for our CSE class with VIT printed on the chest, XL", 800, 1, "VIT Vellore"],
  ["vit-hoodie", "hoody with vit chennai logo, budget 750, size S", 750, 1, "VIT Chennai"],
  ["vit-hoodie", "Want a winter hoodie with the college name, fleece lined, L", 800, 1, "VIT Vellore"],
  ["vit-hoodie", "Looking for an embroidered VIT hoodie for the fest, navy, M", 780, 1, "VIT Chennai"],
  ["vit-hoodie", "Batch of 2027 hoodie, navy blue, unisex XL", 800, 2, "VIT Vellore"],
  ["vit-hoodie", "Cotton pullover hoodie with VIT-AP crest, size M, max 700", 700, 1, "VIT-AP"],
  ["vit-hoodie", "Warm sweatshirt with hood and campus logo for Bhopal winters", 800, 1, "VIT Bhopal"],
  ["campus-bottles", "1 litre steel water bottle with VIT logo, insulated", 450, 1, "VIT Vellore"],
  ["campus-bottles", "Insulated flask that keeps water cold, campus print, 750ml or 1L", 420, 1, "VIT Chennai"],
  ["campus-bottles", "Stainless steel sipper bottle for hostel, leakproof, black", 400, 2, "VIT Vellore"],
  ["campus-bottles", "Need a thermos bottle with our club logo, under 450", 450, 1, "Bengaluru"],
  ["campus-bottles", "Vacuum insulated bottle 1L, matte finish, engraved name", 450, 1, "Pune"],
  ["campus-bottles", "Leak-proof metal water bottle for labs and the gym", 380, 1, "VIT Chennai"],
  ["bulk-notebooks", "A4 ruled notebooks 200 pages, pack of 6, recycled paper", 260, 1, "Chennai"],
  ["bulk-notebooks", "Bulk long notebooks for the semester, single line, 6 pack", 240, 2, "Hyderabad"],
  ["bulk-notebooks", "200 page A4 notebook, ruled, for record work", 250, 1, "Bengaluru"],
  ["bulk-notebooks", "Recycled paper registers for lab records, A4, ruled", 260, 1, "VIT Vellore"],
  ["bulk-notebooks", "Notebook set with college logo cover, 6 subjects", 260, 1, "Chennai"],
  ["bulk-notebooks", "Need 6 A4 notebooks cheap, under 260 for the set", 260, 3, "Hyderabad"],
  ["lab-keyboards", "65% mechanical keyboard, hot-swappable, brown switches, under 2400", 2400, 1, "VIT Vellore"],
  ["lab-keyboards", "Mechanical keyboard for the coding lab, tactile switches, compact", 2300, 1, "Bengaluru"],
  ["lab-keyboards", "Compact RGB mechanical keyboard, wired, budget 2500", 2500, 1, "VIT Chennai"],
  [null, "Custom phone case with my photo printed", 350, 1, "Delhi"],
  [null, "Second-hand cycle for the campus commute", 3000, 1, "VIT Vellore"],
  [null, "Yoga mat 6mm, anti-slip, for the hostel gym", 600, 1, "Coimbatore"],
];
const AUTHORS = ["Ananya R.", "Rohit K.", "Sneha P.", "Arjun M.", "Divya S.", "Karthik V.", "Meera N.", "Vikram T.", "Ishita G.", "Nikhil B.", "Pooja L.", "Rahul D.", "Fatima Z.", "Harsh J.", "Lakshmi A."];

function demands(now: number): Demand[] {
  return RAW.map(([poolId, text, budget, quantity, city], i) => ({
    id: `d-seed-${i + 1}`,
    poolId,
    author: AUTHORS[i % AUTHORS.length],
    text,
    budget,
    quantity,
    city,
    createdAt: now - (i + 3) * 3.7 * H,
    verification: i % 9 === 4 ? "deposit" : i === 25 ? "unverified" : "otp",
    attrs: extractAttributes(text, budget),
  }));
}

function activity(now: number): Activity[] {
  const a = (id: string, poolId: string | null, ago: number, text: string, kind: Activity["kind"]): Activity => ({ id, poolId, at: now - ago, text, kind });
  return [
    a("a1", "vit-hoodie", 5 * H, "Tiruppur Knit Co. bid down from ₹655 to ₹610", "quote"),
    a("a2", "vit-hoodie", 9 * H, "VIT hoodie pool crossed its 400-unit target", "pool"),
    a("a3", "bulk-notebooks", 12 * H, "Deccan Stationers quoted ₹229 per set", "quote"),
    a("a4", "vit-hoodie", 14 * H, "Erode Apparel Works bid down from ₹690 to ₹650", "quote"),
    a("a5", "campus-bottles", 20 * H, "Rajkot Steelware quoted ₹389", "quote"),
    a("a6", "lab-keyboards", 24 * H, "New pool created by AI clustering: 65% mechanical keyboard", "pool"),
  ];
}

export function createSeedState(now = Date.now()): DemoState {
  return {
    version: STATE_VERSION,
    seededAt: now,
    role: "buyer",
    you: { name: "Aarav (you)", phone: null, verifiedVia: null, depositPaid: false },
    youMakerId: "m-you",
    pools: pools(now),
    demands: demands(now),
    makers: structuredClone(makers),
    quotes: quotes(now),
    memberships: [],
    activity: activity(now),
    history: [
      { month: "Jul", gmv: 48_600, commission: 2_430 },
      { month: "Aug", gmv: 112_400, commission: 5_620 },
      { month: "Sep", gmv: 346_800, commission: 17_340 },
      { month: "Oct", gmv: 189_000, commission: 9_450 },
      { month: "Nov", gmv: 261_500, commission: 13_075 },
    ],
  };
}
