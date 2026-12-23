// Money and counting rules. Pure functions, so the same numbers appear on every
// screen, in the tests and (mirrored in SQL) on the server.
import type { Pool, Quote } from "./types.ts";

export const FEE_RATE = 0.05;
export const DEPOSIT = 49;

export const paise = (n: number) => Math.round(n * 100) / 100;
/** Platform fee on one unit. */
export const feeOn = (price: number) => paise(price * FEE_RATE);
/** What a buyer pays per unit. */
export const allIn = (price: number) => paise(price + feeOn(price));
/** Highest whole-rupee bid that stays inside a ceiling once the fee is added. */
export const maxBid = (ceiling: number) => {
  let p = Math.floor(ceiling / (1 + FEE_RATE)) + 1;
  while (allIn(p) > ceiling) p--;
  return p;
};

/** Verified units in a pool. */
export const unitsOf = (p: Pick<Pool, "limits">) => p.limits.reduce((s, [, n]) => s + n, 0);
/** Verified units whose own limit covers this all-in price. */
export const unitsWithin = (p: Pick<Pool, "limits">, allInPrice: number) =>
  p.limits.reduce((s, [limit, n]) => s + (limit >= allInPrice ? n : 0), 0);
/** How many verified units a bid would actually sell. */
export const unitsAt = (p: Pick<Pool, "limits">, price: number) => unitsWithin(p, allIn(price));

/** Demand curve: for each distinct limit, the units still in at that price. */
export function depth(p: Pick<Pool, "limits">) {
  let run = 0;
  return [...p.limits].sort((a, b) => b[0] - a[0]).map(([limit, units]) => ({ limit, units, total: (run += units) }));
}

export const isOpen = (p: Pick<Pool, "status" | "closesAt">, now = Date.now()) =>
  (p.status === "pooling" || p.status === "bidding") && p.closesAt > now;
export const orderValue = (q: Pick<Quote, "price">, units: number) => paise(q.price * units);
