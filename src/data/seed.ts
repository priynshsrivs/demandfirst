import { CATALOG } from "./catalog.ts";
import counts from "./pool-counts.json" with { type: "json" };
import type { PlaceName } from "./places.ts";
import type { Activity, AppState, Maker, Pool, Quote } from "./types.ts";

export const STATE_VERSION = 4;
export const YOUR_MAKER = "m-kanchi";

const H = 3_600_000;
const D = 24 * H;

/** Seed pools: the brief comes from the catalogue, every count from the corpus. */
function pools(now: number): Pool[] {
  const live = CATALOG.map((c): Pool => {
    const n = counts.find((x) => x.id === c.id)!;
    const { opensDaysAgo, closesInHours, ...brief } = c;
    return {
      ...brief,
      openedAt: now - opensDaysAgo * D,
      closesAt: now + closesInHours * H,
      status: n.verified >= c.target ? "bidding" : "pooling",
      limits: n.limits as [number, number][],
      buyers: n.verified,
      places: n.places as Partial<Record<PlaceName, number>>,
      via: { otp: n.otp, deposit: n.deposit },
      excluded: { unverified: n.unverified, flagged: n.flagged.repeatedPhone + n.flagged.limitTooLow },
      award: null,
      paidUnits: 0,
    };
  });
  const sample: Pool = {
    id: "fest-tees",
    title: "Fest t-shirts, sample finished order",
    product: "t-shirt",
    category: "Apparel",
    icon: "tshirt",
    unit: "t-shirt",
    units: "t-shirts",
    summary: "Made-up order that shows what a finished pool looks like. No real order has been delivered.",
    spec: [
      ["Fabric", "180 GSM combed cotton"],
      ["Artwork", "Two-colour screen print"],
      ["Sizes", "S to XXL"],
    ],
    target: 1000,
    ceiling: 349,
    guide: { unit: 262, setup: 32_400, at: [500, 1000, 1200] },
    openedAt: now - 92 * D,
    closesAt: now - 78 * D,
    status: "delivered",
    limits: [
      [349, 720],
      [329, 340],
      [310, 140],
    ],
    buyers: 1200,
    places: { "VIT Vellore": 1200 },
    via: { otp: 1104, deposit: 96 },
    excluded: { unverified: 0, flagged: 0 },
    award: { quoteId: "q-tees", at: now - 78 * D, price: 289, units: 1200 },
    paidUnits: 1200,
  };
  return [...live, sample];
}

/** Invented manufacturers. Ratings and order counts are sample data. */
const MAKERS: Maker[] = [
  { id: "m-tiruppur", name: "Tiruppur Knit Co.", city: "Tiruppur", rating: 4.6, orders: 214 },
  { id: "m-ludhiana", name: "Ludhiana Woollens", city: "Ludhiana", rating: 4.8, orders: 388 },
  { id: "m-erode", name: "Erode Apparel Works", city: "Erode", rating: 4.7, orders: 156 },
  { id: "m-rajkot", name: "Rajkot Steelware", city: "Rajkot", rating: 4.4, orders: 97 },
  { id: "m-kovai", name: "Coimbatore Thermoware", city: "Coimbatore", rating: 4.7, orders: 140 },
  { id: "m-sivakasi", name: "Sivakasi Paper Mills", city: "Sivakasi", rating: 4.5, orders: 520 },
  { id: "m-deccan", name: "Deccan Stationers", city: "Hyderabad", rating: 4.8, orders: 233 },
  { id: "m-kolkata", name: "Kolkata Binding House", city: "Kolkata", rating: 4.3, orders: 61 },
  { id: YOUR_MAKER, name: "Kanchi Contract Works", city: "Kanchipuram", rating: 4.5, orders: 72 },
];

/** The lowest price each simulated rival will go to, by pool/maker. */
export const RIVAL_FLOORS: Record<string, number> = {
  "vit-hoodie/m-tiruppur": 598,
  "vit-hoodie/m-ludhiana": 700,
  "vit-hoodie/m-erode": 635,
  "campus-bottles/m-rajkot": 372,
  "campus-bottles/m-kovai": 380,
  "bulk-notebooks/m-sivakasi": 205,
  "bulk-notebooks/m-deccan": 220,
  "bulk-notebooks/m-kolkata": 230,
};

function quotes(now: number): Quote[] {
  const q = (
    id: string,
    poolId: string,
    makerId: string,
    price: number,
    days: number,
    note: string,
    ago: number,
    opening?: number,
  ): Quote => ({
    id,
    poolId,
    makerId,
    price,
    days,
    note,
    at: now - ago,
    history: opening
      ? [
          { price: opening, at: now - ago - 20 * H },
          { price, at: now - ago },
        ]
      : [{ price, at: now - ago }],
  });
  return [
    q("q-ludhiana", "vit-hoodie", "m-ludhiana", 720, 12, "360 GSM fleece, embroidery included", 30 * H),
    q("q-erode", "vit-hoodie", "m-erode", 650, 14, "330 GSM, embroidery, packed by size", 14 * H, 690),
    q("q-tiruppur", "vit-hoodie", "m-tiruppur", 610, 16, "320 GSM, embroidery, packed by size and campus", 5 * H, 655),
    q("q-rajkot", "campus-bottles", "m-rajkot", 389, 10, "SS 304, engraving, 12 hours cold", 20 * H),
    q("q-kovai", "campus-bottles", "m-kovai", 402, 8, "SS 304, powder coat, 24 hours cold", 9 * H),
    q("q-sivakasi", "bulk-notebooks", "m-sivakasi", 214, 9, "70 GSM recycled, case bound", 26 * H, 226),
    q("q-deccan", "bulk-notebooks", "m-deccan", 229, 6, "75 GSM, cover print included", 12 * H),
    q("q-kolkata", "bulk-notebooks", "m-kolkata", 238, 11, "68 GSM, stitched binding", 40 * H),
    q("q-tees", "fest-tees", "m-tiruppur", 289, 11, "180 GSM combed cotton, two-colour print", 80 * D),
  ];
}

function activity(now: number): Activity[] {
  const a = (id: string, poolId: string, ago: number, kind: Activity["kind"], text: string): Activity => ({
    id,
    poolId,
    at: now - ago,
    kind,
    text,
  });
  return [
    a("a1", "vit-hoodie", 5 * H, "quote", "Tiruppur Knit Co. lowered its bid from ₹655 to ₹610"),
    a("a2", "campus-bottles", 9 * H, "quote", "Coimbatore Thermoware bid ₹402"),
    a("a3", "bulk-notebooks", 12 * H, "quote", "Deccan Stationers bid ₹229"),
    a("a4", "vit-hoodie", 14 * H, "quote", "Erode Apparel Works lowered its bid from ₹690 to ₹650"),
    a("a5", "vit-hoodie", 16 * H, "pool", "VIT custom batch hoodie reached its target of 400"),
    a("a6", "lab-keyboards", 24 * H, "pool", "New pool: 65% mechanical keyboard"),
  ];
}

export function createSeedState(now = Date.now()): AppState {
  return {
    version: STATE_VERSION,
    seededAt: now,
    role: "buyer",
    you: { via: null, phoneEnd: null },
    makerId: YOUR_MAKER,
    pools: pools(now),
    makers: structuredClone(MAKERS),
    quotes: quotes(now),
    demands: [],
    memberships: [],
    activity: activity(now),
  };
}
