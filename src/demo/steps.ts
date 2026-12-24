// The guided demo. Each step builds its whole state from the seed, so any step can
// be opened directly: after a refresh, going back, or running the demo twice.
import type { PlaceName } from "../data/places.ts";
import { award, join, pay, postDemand, submitQuote, verify } from "../data/rules.ts";
import type { AppState } from "../data/types.ts";

export interface TourView {
  /** text for the buyer screen or the map, and whether to put it through the matcher yet */
  demand?: { text: string; limit: number; place: PlaceName; run: boolean };
  /** open the bid form on this pool, with this price filled in */
  bid?: { poolId: string; price: number };
}
export interface TourStep {
  id: string;
  route: string;
  /** the data-tour element to bring into view */
  target: string;
  title: string;
  body: string;
  /** seconds a presenter needs */
  seconds: number;
  /** seconds in the one-minute version; missing means the step is left out of it */
  short?: number;
  /** the moment the order is settled: buttons and thread fly */
  cheer?: true;
  state: (seed: AppState) => AppState;
  view?: TourView;
}

const HOODIE = "vit-hoodie";
export const STUDENT = {
  text: "Navy VIT hoodie with embroidered logo, size L, under ₹800",
  limit: 800,
  place: "VIT Vellore" as const,
};

/** Leaves one of the 500 places open, so the student in the story can take it. */
const opening = (s: AppState): AppState => ({
  ...s,
  pools: s.pools.map((p) =>
    p.id !== HOODIE
      ? p
      : {
          ...p,
          buyers: p.buyers - 1,
          via: { ...p.via, otp: p.via.otp - 1 },
          places: { ...p.places, [STUDENT.place]: p.places[STUDENT.place]! - 1 },
          limits: p.limits.map(([l, n]) => [l, l === STUDENT.limit ? n - 1 : n] as [number, number]),
        },
  ),
  // Tiruppur has not made its winning move yet.
  quotes: s.quotes.map((q) =>
    q.id === "q-tiruppur"
      ? { ...q, price: q.history[0].price, at: q.history[0].at, history: q.history.slice(0, 1) }
      : q,
  ),
  activity: s.activity.filter((a) => a.id !== "a1"),
});
const joined = (s: AppState) => {
  const t = s.seededAt,
    r = postDemand(verify(opening(s), "otp", "10", t), { ...STUDENT, qty: 1 }, t);
  return join(r.state, HOODIE, r.demand.id, t);
};
const bid610 = (s: AppState) => {
  const j = joined(s);
  return submitQuote(j, HOODIE, "m-tiruppur", { price: 610, days: 16 }, s.seededAt);
};
const paid = (s: AppState) => pay(award(bid610(s), HOODIE, s.seededAt), HOODIE, s.seededAt).state;

export const STEPS: TourStep[] = [
  {
    id: "start",
    route: "/",
    target: "hero",
    seconds: 12,
    short: 8,
    state: opening,
    title: "Factories guess what will sell.",
    body: "We start from the other end: read what people ask for, group it, then let factories bid. These are five of the messages behind this hoodie.",
  },
  {
    id: "write",
    route: "/buyer",
    target: "form",
    seconds: 10,
    state: opening,
    view: { demand: { ...STUDENT, run: false } },
    title: "A student writes one sentence.",
    body: "No product page and no category. Just what they want, and the most they would pay.",
  },
  {
    id: "match",
    route: "/buyer",
    target: "match",
    seconds: 20,
    short: 16,
    state: opening,
    view: { demand: { ...STUDENT, run: true } },
    title: "The model finds 499 others.",
    body: "A language model reads the sentence on this device. Meaning, product and details add up to one score, and every part of it is shown.",
  },
  {
    id: "map",
    route: "/map",
    target: "map",
    seconds: 14,
    state: opening,
    view: { demand: { ...STUDENT, run: true } },
    title: "Same meaning, same place.",
    body: "1,735 messages, sorted by the model alone. This one lands with the other hoodies.",
  },
  {
    id: "count",
    route: "/buyer",
    target: "mine",
    seconds: 14,
    state: joined,
    title: "Buyer number 500, confirmed.",
    body: "One phone, one place. Another 17 sign-ups are listed but never counted, so factories see only confirmed demand.",
  },
  {
    id: "book",
    route: "/pools/vit-hoodie",
    target: "book",
    seconds: 20,
    short: 14,
    state: joined,
    title: "₹720 cannot win.",
    body: "Every buyer set a limit. At ₹720 only 200 would stay, and the order needs 400. A factory has to bid low enough to keep them.",
  },
  {
    id: "bid",
    route: "/pools/vit-hoodie",
    target: "bids",
    seconds: 14,
    short: 10,
    state: bid610,
    title: "₹610 takes the lead.",
    body: "Tiruppur drops from ₹655 and moves to the top. All 500 buyers stay at this price.",
  },
  {
    id: "award",
    route: "/admin",
    target: "award",
    seconds: 14,
    state: bid610,
    title: "The rule picks, a person confirms.",
    body: "₹610 is the best bid that keeps enough buyers. It is worth ₹3,05,000 to the factory, before a single hoodie is made.",
  },
  {
    id: "price",
    route: "/buyer",
    target: "mine",
    seconds: 14,
    short: 12,
    cheer: true,
    state: paid,
    title: "₹640.50, nothing hidden.",
    body: "₹610 to the factory and ₹30.50 to us. The student paid only after the price was final. Payment is simulated here.",
  },
  {
    id: "proof",
    route: "/ai",
    target: "results",
    seconds: 16,
    state: paid,
    title: "Is the AI needed? We measured it.",
    body: "On 126 messages it had never seen, it scored 0.93 and plain keywords 0.90. The lead is small, and we say so.",
  },
  {
    id: "money",
    route: "/pitch",
    target: "money",
    seconds: 14,
    state: paid,
    title: "Find buyers, then manufacture.",
    body: "One order, ₹15,250 in fees, and no unsold stock. Every cost we know of is on this page, and you can change the numbers.",
  },
];
export const stepsFor = (length: "full" | "short") => (length === "full" ? STEPS : STEPS.filter((s) => s.short));
