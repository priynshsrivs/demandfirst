// Every state change in the app, as pure functions: (state, input) -> new state,
// or a RuleError the screen can show. The server enforces the same rules in SQL.
import { detectProduct } from "../ai/attributes.ts";
import { formatINR } from "../lib/utils.ts";
import { guidePrice } from "./catalog.ts";
import type { PlaceName } from "./places.ts";
import { allIn, feeOn, isOpen, maxBid, paise, unitsAt, unitsOf } from "./pricing.ts";
import { priceToWin, rankQuotes, winningQuote } from "./ranking.ts";
import { FLAG_TEXT, tooLow, type Standing } from "./risk.ts";
import type { Activity, AppState, Demand, Membership, Pool, Quote, Receipt, Via } from "./types.ts";

export class RuleError extends Error {}
const fail = (message: string): never => {
  throw new RuleError(message);
};

export const MAX_TEXT = 160;
export const MAX_QTY = 5;

let serial = 0;
const uid = (prefix: string, now: number) => `${prefix}-${now.toString(36)}${(serial++).toString(36)}`;
const note = (s: AppState, now: number, kind: Activity["kind"], poolId: string | null, text: string): Activity[] =>
  [{ id: uid("a", now), poolId, at: now, kind, text }, ...s.activity].slice(0, 40);
const patchPool = (s: AppState, id: string, fn: (p: Pool) => Pool) => s.pools.map((p) => (p.id === id ? fn(p) : p));

export const poolOf = (s: AppState, id: string): Pool =>
  s.pools.find((p) => p.id === id) ?? fail("This pool no longer exists.");
export const quotesOf = (s: AppState, poolId: string) => s.quotes.filter((q) => q.poolId === poolId);
export const rankedOf = (s: AppState, poolId: string) => rankQuotes(quotesOf(s, poolId), s.makers);
export const guideFloor = (p: Pool) => (p.guide ? guidePrice(p.guide, Math.max(...p.guide.at)) : 0);

/** Add one verified order to a pool's counts. */
function count(p: Pool, m: Pick<Membership, "limit" | "qty" | "place">, via: Via): Pool {
  const limit = Math.min(m.limit, p.ceiling);
  const has = p.limits.some(([l]) => l === limit);
  const limits = (
    has
      ? p.limits.map(([l, n]) => [l, l === limit ? n + m.qty : n] as [number, number])
      : [...p.limits, [limit, m.qty] as [number, number]]
  ).sort((a, b) => b[0] - a[0]);
  const next: Pool = {
    ...p,
    limits,
    buyers: p.buyers + 1,
    via: { ...p.via, [via]: p.via[via] + 1 },
    places: { ...p.places, [m.place]: (p.places[m.place] ?? 0) + 1 },
  };
  return next.status === "pooling" && unitsOf(next) >= next.target ? { ...next, status: "bidding" } : next;
}
const standingFor = (p: Pool, limit: number, via: Via | null): Standing =>
  !via ? "unverified" : p.guide && tooLow(limit, guideFloor(p)) ? "limit-too-low" : "verified";

export function postDemand(
  s: AppState,
  input: { text: string; limit: number; qty: number; place: PlaceName },
  now = Date.now(),
): { state: AppState; demand: Demand } {
  const text = input.text.trim().replace(/\s+/g, " ");
  if (text.length < 3) fail("Write what you want in a few words.");
  if (text.length > MAX_TEXT) fail(`Keep it under ${MAX_TEXT} characters.`);
  if (!Number.isInteger(input.limit) || input.limit < 10 || input.limit > 200_000)
    fail("Enter the most you would pay per unit, from ₹10 to ₹2,00,000.");
  if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > MAX_QTY) fail(`Quantity must be 1 to ${MAX_QTY}.`);
  const demand: Demand = {
    id: uid("d", now),
    text,
    limit: input.limit,
    qty: input.qty,
    place: input.place,
    at: now,
    poolId: null,
  };
  return { state: { ...s, demands: [demand, ...s.demands] }, demand };
}

export function join(s: AppState, poolId: string, demandId: string, now = Date.now()): AppState {
  const pool = poolOf(s, poolId);
  const d = s.demands.find((x) => x.id === demandId) ?? fail("Write your demand first.");
  if (!isOpen(pool, now)) fail("This pool has closed.");
  if (s.memberships.some((m) => m.poolId === poolId)) fail("You are already in this pool.");
  const m: Membership = {
    poolId,
    demandId,
    qty: d.qty,
    limit: d.limit,
    place: d.place,
    standing: standingFor(pool, d.limit, s.you.via),
    joinedAt: now,
    paid: null,
  };
  const before = unitsOf(pool);
  const pools = patchPool(s, poolId, (p) =>
    m.standing === "verified"
      ? count(p, m, s.you.via!)
      : {
          ...p,
          excluded:
            m.standing === "unverified"
              ? { ...p.excluded, unverified: p.excluded.unverified + 1 }
              : { ...p.excluded, flagged: p.excluded.flagged + 1 },
        },
  );
  const next: AppState = {
    ...s,
    pools,
    memberships: [...s.memberships, m],
    demands: s.demands.map((x) => (x.id === demandId ? { ...x, poolId } : x)),
  };
  const text =
    m.standing === "verified"
      ? `A verified buyer from ${d.place} joined ${pool.title} with ${d.qty} ${d.qty > 1 ? pool.units : pool.unit}`
      : `A sign-up from ${d.place} is listed but not counted: ${FLAG_TEXT[m.standing].toLowerCase()}`;
  next.activity = note(next, now, m.standing === "verified" ? "join" : "flag", poolId, text);
  if (before < pool.target && unitsOf(poolOf(next, poolId)) >= pool.target)
    next.activity = note(next, now, "pool", poolId, `${pool.title} reached its target of ${pool.target}`);
  return next;
}

/** Confirm a phone or place the commitment, then count any sign-ups that were waiting for it. */
export function verify(s: AppState, via: Via, phoneEnd: string | null, now = Date.now()): AppState {
  const you = { via: s.you.via ?? via, phoneEnd: phoneEnd ?? s.you.phoneEnd };
  let next: AppState = { ...s, you };
  for (const m of s.memberships.filter((x) => x.standing === "unverified")) {
    const pool = poolOf(next, m.poolId);
    if (!isOpen(pool, now)) continue;
    const standing = standingFor(pool, m.limit, you.via);
    next = {
      ...next,
      memberships: next.memberships.map((x) => (x.poolId === m.poolId ? { ...x, standing } : x)),
      pools: patchPool(next, m.poolId, (p) => {
        const freed = { ...p, excluded: { ...p.excluded, unverified: p.excluded.unverified - 1 } };
        return standing === "verified"
          ? count(freed, m, you.via!)
          : { ...freed, excluded: { ...freed.excluded, flagged: freed.excluded.flagged + 1 } };
      }),
    };
    next.activity = note(
      next,
      now,
      "join",
      m.poolId,
      `A sign-up from ${m.place} was verified and now counts in ${pool.title}`,
    );
  }
  return next;
}

export function createPool(s: AppState, demandId: string, now = Date.now()): { state: AppState; pool: Pool } {
  const d = s.demands.find((x) => x.id === demandId) ?? fail("Write your demand first.");
  if (d.poolId) fail("This demand is already in a pool.");
  const clause = d.text.split(/[,.;]/)[0].trim();
  const title = clause.length <= 56 ? clause : `${clause.slice(0, 56).replace(/\s+\S*$/, "")}…`;
  const pool: Pool = {
    id: uid("pool", now),
    title: title.charAt(0).toUpperCase() + title.slice(1),
    product: detectProduct(d.text) ?? "other",
    category: "New",
    icon: "package",
    unit: "unit",
    units: "units",
    summary: "Started from one demand. It needs more buyers before manufacturers can price it.",
    spec: [],
    target: 100,
    ceiling: d.limit,
    guide: null,
    openedAt: now,
    closesAt: now + 14 * 86_400_000,
    status: "pooling",
    limits: [],
    buyers: 0,
    places: {},
    via: { otp: 0, deposit: 0 },
    excluded: { unverified: 0, flagged: 0 },
    award: null,
    paidUnits: 0,
    createdByYou: true,
  };
  const opened: AppState = { ...s, pools: [...s.pools, pool] };
  opened.activity = note(opened, now, "pool", pool.id, `New pool: ${pool.title}`);
  const state = join(opened, pool.id, demandId, now);
  return { state, pool: poolOf(state, pool.id) };
}

/** Bids only improve: a new bid must be cheaper and no slower than your last one. */
export function submitQuote(
  s: AppState,
  poolId: string,
  makerId: string,
  bid: { price: number; days: number; note?: string },
  now = Date.now(),
): AppState {
  const pool = poolOf(s, poolId);
  const maker = s.makers.find((m) => m.id === makerId) ?? fail("Unknown manufacturer.");
  const mine = s.quotes.find((q) => q.poolId === poolId && q.makerId === makerId);
  if (!isOpen(pool, now)) fail("Bidding has closed for this pool.");
  if (!Number.isInteger(bid.price) || bid.price < 1) fail("Enter a price in whole rupees.");
  if (allIn(bid.price) > pool.ceiling)
    fail(
      `With the 5% fee, ${formatINR(bid.price)} becomes ${formatINR(allIn(bid.price))}. The ceiling is ${formatINR(pool.ceiling)}, so bid ${formatINR(maxBid(pool.ceiling))} or less.`,
    );
  if (!Number.isInteger(bid.days) || bid.days < 3 || bid.days > 60) fail("Delivery must be 3 to 60 days.");
  if (mine && bid.price >= mine.price) fail(`Bids only go down. Your current bid is ${formatINR(mine.price)}.`);
  if (mine && bid.days > mine.days) fail(`A new bid cannot be slower than your current ${mine.days} days.`);
  const step = { price: bid.price, at: now };
  const text = (bid.note ?? "").trim().slice(0, 120);
  const q: Quote = mine
    ? { ...mine, price: bid.price, days: bid.days, note: text || mine.note, at: now, history: [...mine.history, step] }
    : { id: uid("q", now), poolId, makerId, price: bid.price, days: bid.days, note: text, at: now, history: [step] };
  const next: AppState = { ...s, quotes: mine ? s.quotes.map((x) => (x.id === q.id ? q : x)) : [...s.quotes, q] };
  next.activity = note(
    next,
    now,
    "quote",
    poolId,
    mine
      ? `${maker.name} lowered its bid from ${formatINR(mine.price)} to ${formatINR(bid.price)}`
      : `${maker.name} bid ${formatINR(bid.price)}`,
  );
  return next;
}

export function award(s: AppState, poolId: string, now = Date.now()): AppState {
  const pool = poolOf(s, poolId);
  if (pool.award) fail("This pool is already awarded.");
  if (pool.status === "delivered") fail("This pool has closed.");
  if (!quotesOf(s, poolId).length) fail("There are no bids to accept yet.");
  if (unitsOf(pool) < pool.target)
    fail(`The pool has ${unitsOf(pool)} verified ${pool.units}. It needs ${pool.target}.`);
  const win =
    winningQuote(pool, quotesOf(s, poolId), s.makers) ?? fail(`No bid is low enough for ${pool.target} buyers yet.`);
  const units = unitsAt(pool, win.quote.price);
  const next: AppState = {
    ...s,
    pools: patchPool(s, poolId, (p) => ({
      ...p,
      status: "awarded",
      award: { quoteId: win.quote.id, at: now, price: win.quote.price, units },
    })),
  };
  next.activity = note(
    next,
    now,
    "award",
    poolId,
    `${win.maker.name} won ${pool.title} at ${formatINR(win.quote.price)} for ${units} ${pool.units}`,
  );
  return next;
}

/** What you owe once a bid is accepted, or why you owe nothing. */
export function dues(
  s: AppState,
  m: Membership,
): { state: "waiting" | "not-counted" | "released" | "due" | "paid"; unitPrice?: number; total?: number } {
  const pool = poolOf(s, m.poolId);
  if (m.paid) return { state: "paid", unitPrice: m.paid.unitPrice, total: m.paid.total };
  if (!pool.award) return { state: "waiting" };
  if (m.standing !== "verified") return { state: "not-counted" };
  if (Math.min(m.limit, pool.ceiling) < allIn(pool.award.price))
    return { state: "released", unitPrice: pool.award.price };
  return { state: "due", unitPrice: pool.award.price, total: paise(allIn(pool.award.price) * m.qty) };
}

export function pay(s: AppState, poolId: string, now = Date.now()): { state: AppState; receipt: Receipt } {
  const m = s.memberships.find((x) => x.poolId === poolId) ?? fail("You are not in this pool.");
  if (m.paid) return { state: s, receipt: m.paid };
  const d = dues(s, m);
  if (d.state === "waiting") fail("No bid has been accepted yet, so nothing is due.");
  if (d.state === "released") fail("The final price is above your limit. You owe nothing.");
  if (d.state === "not-counted") fail("This sign-up was never verified, so it is not part of the order.");
  const unitPrice = poolOf(s, poolId).award!.price;
  const goods = paise(unitPrice * m.qty),
    fee = paise(feeOn(unitPrice) * m.qty);
  const receipt: Receipt = {
    at: now,
    unitPrice,
    qty: m.qty,
    goods,
    fee,
    total: paise(goods + fee),
    ref: `DEMO-${now.toString(36).slice(-6).toUpperCase()}`,
  };
  const next: AppState = {
    ...s,
    memberships: s.memberships.map((x) => (x.poolId === poolId ? { ...x, paid: receipt } : x)),
    pools: patchPool(s, poolId, (p) => ({ ...p, paidUnits: p.paidUnits + m.qty })),
  };
  next.activity = note(
    next,
    now,
    "pay",
    poolId,
    `Simulated payment of ${formatINR(receipt.total)}, including a ${formatINR(fee)} fee`,
  );
  return { state: next, receipt };
}

/** Simulated competitor: if you lead, the rival with the most room answers once, never below its own floor. */
export function rivalAnswer(
  s: AppState,
  poolId: string,
  floors: Record<string, number>,
  now = Date.now(),
): { state: AppState; maker: string; price: number } | null {
  const pool = poolOf(s, poolId);
  if (!isOpen(pool, now)) return null;
  const ranked = rankedOf(s, poolId);
  if (ranked[0]?.maker.id !== s.makerId) return null;
  const best = ranked
    .slice(1)
    .flatMap((r) => {
      const floor = floors[`${poolId}/${r.maker.id}`];
      if (floor === undefined || r.quote.price <= floor) return [];
      const price = priceToWin(
        r.quote,
        quotesOf(s, poolId).filter((q) => q.id !== r.quote.id),
        s.makers,
        r.quote.price - 1,
      );
      return price !== null && price >= floor ? [{ r, price }] : [];
    })
    .sort((a, b) => b.price - a.price)[0];
  if (!best) return null;
  return {
    state: submitQuote(s, poolId, best.r.maker.id, { price: best.price, days: best.r.quote.days }, now),
    maker: best.r.maker.name,
    price: best.price,
  };
}
