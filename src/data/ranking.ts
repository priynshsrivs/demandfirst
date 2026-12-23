import type { Maker, Pool, Quote } from "./types.ts";
import { unitsAt } from "./pricing.ts";

/** Price dominates, but a cheap, slow, low-rated bid can still lose. */
export const RANK_WEIGHTS = { price: 0.65, rating: 0.2, delivery: 0.15 };

export interface RankedQuote {
  quote: Quote;
  maker: Maker;
  score: number;
  parts: { price: number; rating: number; delivery: number };
  rank: number;
}

/** Best first. A tie goes to the lower price, then to whoever bid earlier. */
export function rankQuotes(quotes: Quote[], makers: Maker[]): RankedQuote[] {
  if (!quotes.length) return [];
  const minPrice = Math.min(...quotes.map((q) => q.price));
  const minDays = Math.min(...quotes.map((q) => q.days));
  return quotes
    .flatMap((quote) => {
      const maker = makers.find((m) => m.id === quote.makerId);
      if (!maker) return [];
      const parts = {
        price: RANK_WEIGHTS.price * (minPrice / quote.price),
        rating: RANK_WEIGHTS.rating * (maker.rating / 5),
        delivery: RANK_WEIGHTS.delivery * (minDays / quote.days),
      };
      return [{ quote, maker, parts, score: parts.price + parts.rating + parts.delivery, rank: 0 }];
    })
    .sort((a, b) => b.score - a.score || a.quote.price - b.quote.price || a.quote.at - b.quote.at)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** The quote an admin can accept: best ranked among those that still sell the target quantity. */
export function winningQuote(
  pool: Pick<Pool, "limits" | "target">,
  quotes: Quote[],
  makers: Maker[],
): RankedQuote | null {
  return rankQuotes(quotes, makers).find((r) => unitsAt(pool, r.quote.price) >= pool.target) ?? null;
}

/** The highest price at which `candidate` would rank first against `others` (binary search, ₹1 steps). */
export function priceToWin(
  candidate: Omit<Quote, "price">,
  others: Quote[],
  makers: Maker[],
  max: number,
): number | null {
  let lo = 1,
    hi = max,
    ans: number | null = null;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const first = rankQuotes([...others, { ...candidate, price: mid }], makers)[0];
    if (first?.quote.id === candidate.id) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
