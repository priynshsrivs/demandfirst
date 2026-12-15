import type { Maker, Quote } from "@/data/types";

/** Supplier ranking weights. Price dominates, but a cheap, slow, low-rated bid can still lose. */
export const WEIGHTS = { price: 0.65, rating: 0.2, delivery: 0.15 };

export interface RankedQuote {
  quote: Quote;
  maker: Maker;
  score: number;
  parts: { price: number; rating: number; delivery: number };
  rank: number;
}

export function rankQuotes(quotes: Quote[], makers: Maker[]): RankedQuote[] {
  if (!quotes.length) return [];
  const minPrice = Math.min(...quotes.map((q) => q.price));
  const minDays = Math.min(...quotes.map((q) => q.deliveryDays));
  return quotes
    .map((quote) => {
      const maker = makers.find((m) => m.id === quote.makerId)!;
      const parts = {
        price: WEIGHTS.price * (minPrice / quote.price),
        rating: WEIGHTS.rating * (maker.rating / 5),
        delivery: WEIGHTS.delivery * (minDays / quote.deliveryDays),
      };
      return { quote, maker, parts, score: parts.price + parts.rating + parts.delivery, rank: 0 };
    })
    .sort((a, b) => b.score - a.score || a.quote.price - b.quote.price)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** The highest price at which `candidate` would still rank #1 against `others` (binary search, ₹1 steps). */
export function priceToWin(candidate: Omit<Quote, "price">, others: Quote[], makers: Maker[], ceiling: number): number | null {
  let lo = 1, hi = ceiling, ans: number | null = null;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const ranked = rankQuotes([...others, { ...candidate, price: mid } as Quote], makers);
    if (ranked[0].quote.id === candidate.id) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
