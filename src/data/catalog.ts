// What each seed pool is: the brief, the target and the price guide. Head counts
// are not here; they are counted from the corpus into pool-counts.json.

/** Guide price at a quantity: a unit cost plus the one-off setup shared by everyone. */
export interface PriceGuide {
  unit: number;
  setup: number;
  at: number[];
}
export const guidePrice = (g: PriceGuide, qty: number) => Math.round(g.unit + g.setup / qty);

export type PoolIcon = "hoodie" | "bottle" | "notebook" | "keyboard" | "tshirt" | "package";

export interface CatalogEntry {
  id: string;
  title: string;
  product: string;
  category: string;
  icon: PoolIcon;
  /** what one unit is */
  unit: string;
  units: string;
  summary: string;
  spec: [label: string, value: string][];
  target: number;
  /** the most the pool accepts per unit, platform fee included */
  ceiling: number;
  guide: PriceGuide;
  opensDaysAgo: number;
  closesInHours: number;
}

export const CATALOG: CatalogEntry[] = [
  {
    id: "vit-hoodie",
    title: "VIT custom batch hoodie",
    product: "hoodie",
    category: "Apparel",
    icon: "hoodie",
    unit: "hoodie",
    units: "hoodies",
    summary: "Heavyweight cotton-fleece pullover hoodie with embroidered VIT lettering. Navy, sizes S to XXL.",
    spec: [
      ["Fabric", "320 GSM cotton-rich brushed fleece"],
      ["Colour", "Navy"],
      ["Sizes", "S to XXL"],
      ["Artwork", "VIT lettering, 22 cm wide, embroidered"],
      ["Trim", "2×2 rib at cuffs and hem, flat drawcord"],
      ["Packing", "By size, by campus"],
    ],
    target: 400,
    ceiling: 800,
    guide: { unit: 565, setup: 22_500, at: [100, 250, 400, 500, 750] },
    opensDaysAgo: 9,
    closesInHours: 53,
  },
  {
    id: "campus-bottles",
    title: "Insulated campus bottle, 1 litre",
    product: "bottle",
    category: "Drinkware",
    icon: "bottle",
    unit: "bottle",
    units: "bottles",
    summary: "Double-wall steel bottle, 1 litre, with a laser-engraved campus logo and a leak-proof lid.",
    spec: [
      ["Body", "SS 304, double wall, vacuum insulated"],
      ["Volume", "1 litre"],
      ["Artwork", "Laser engraving, one position"],
      ["Lid", "Screw lid with silicone seal"],
      ["Packing", "Single carton, by campus"],
    ],
    target: 600,
    ceiling: 450,
    guide: { unit: 352, setup: 19_800, at: [200, 400, 600, 900] },
    opensDaysAgo: 6,
    closesInHours: 107,
  },
  {
    id: "bulk-notebooks",
    title: "A4 ruled notebooks, set of 6",
    product: "notebook",
    category: "Stationery",
    icon: "notebook",
    unit: "set",
    units: "sets",
    summary: "Six 200-page A4 ruled notebooks on recycled paper, sold as a semester set.",
    spec: [
      ["Paper", "70 GSM recycled, single line"],
      ["Pages", "200 per book, six books"],
      ["Binding", "Case bound"],
      ["Cover", "One-colour campus print"],
      ["Packing", "Shrink-wrapped set"],
    ],
    target: 800,
    ceiling: 260,
    guide: { unit: 196, setup: 14_400, at: [300, 500, 800, 1500] },
    opensDaysAgo: 5,
    closesInHours: 146,
  },
  {
    id: "lab-keyboards",
    title: "65% mechanical keyboard",
    product: "keyboard",
    category: "Electronics",
    icon: "keyboard",
    unit: "keyboard",
    units: "keyboards",
    summary: "Compact 65% keyboard with hot-swappable tactile switches, for coding labs and hostel rooms.",
    spec: [
      ["Layout", "65%, 68 keys"],
      ["Switches", "Tactile, hot-swappable"],
      ["Connection", "USB-C, detachable cable"],
      ["Keycaps", "PBT, double-shot"],
      ["Packing", "Retail box"],
    ],
    target: 150,
    ceiling: 2400,
    guide: { unit: 1980, setup: 25_500, at: [50, 100, 150, 300] },
    opensDaysAgo: 1,
    closesInHours: 288,
  },
];

/** Cheapest guide price per pool, used by the limit rule in risk.ts. */
export const GUIDE_FLOOR: Record<string, number> = Object.fromEntries(
  CATALOG.map((c) => [c.id, guidePrice(c.guide, Math.max(...c.guide.at))]),
);
