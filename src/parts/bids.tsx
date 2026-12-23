import { ArrowDown } from "lucide-react";
import { useFlip } from "@/ui/bits";
import { allIn, unitsAt, unitsOf } from "@/data/pricing";
import { rankQuotes } from "@/data/ranking";
import { useStore } from "@/data/store";
import type { Pool, Quote } from "@/data/types";
import { cn, formatINR, formatNum } from "@/lib/utils";

/** Live ranking of the bids on a pool. Rows slide when the order changes. */
export function BidTable({ pool, mine, extra }: { pool: Pool; mine?: string; extra?: Quote }) {
  const makers = useStore((s) => s.makers);
  const quotes = useStore((s) =>
    s.quotes.filter((q) => q.poolId === pool.id && (!extra || q.makerId !== extra.makerId)),
  );
  const ranked = rankQuotes(extra ? [...quotes, extra] : quotes, makers);
  const body = useFlip<HTMLTableSectionElement>(ranked.map((r) => `${r.maker.id}${r.quote.price}`).join());
  const total = unitsOf(pool);
  return (
    <table className="sheet-table">
      <caption className="sr-only">Bids for {pool.title}, best ranked first</caption>
      <thead>
        <tr>
          <th scope="col" className="w-8 pl-1!">
            #
          </th>
          <th scope="col">Manufacturer</th>
          <th scope="col" className="r">
            Bid
          </th>
          <th scope="col" className="r hidden sm:table-cell">
            Buyer pays
          </th>
          <th scope="col" className="r hidden md:table-cell">
            Days
          </th>
          <th scope="col" className="r">
            Buyers kept
          </th>
        </tr>
      </thead>
      <tbody ref={body}>
        {ranked.map((r) => {
          const kept = unitsAt(pool, r.quote.price);
          const won = pool.award?.quoteId === r.quote.id;
          const first = r.quote.history[0]?.price;
          return (
            <tr
              key={r.maker.id}
              data-flip={r.maker.id}
              className={cn(mine === r.maker.id && "bg-tint", won && "font-medium")}
            >
              <td className="num pl-1 text-lg">{r.rank}</td>
              <td>
                <span className="font-medium">{r.maker.name}</span>
                {mine === r.maker.id && <span className="text-soft"> (you)</span>}
                <span className="block text-[0.8125rem] leading-snug text-soft">
                  {won ? <span className="font-medium text-good">Accepted. </span> : null}
                  {r.maker.city}, rated {r.maker.rating}
                  <span className="md:hidden">, {r.quote.days} days</span>
                </span>
              </td>
              <td className="r">
                <span className="num text-lg">{formatINR(r.quote.price)}</span>
                {first !== undefined && first > r.quote.price && (
                  <span className="flex items-baseline justify-end gap-0.5 text-[0.8125rem] text-soft">
                    <ArrowDown className="size-3 self-center" aria-hidden />
                    <span className="sr-only">down </span>from <span className="num">{formatINR(first)}</span>
                  </span>
                )}
              </td>
              <td className="r num hidden text-lg sm:table-cell">{formatINR(allIn(r.quote.price))}</td>
              <td className="r num hidden text-lg md:table-cell">{r.quote.days}</td>
              <td className="r">
                <span className="num text-lg">{formatNum(kept)}</span>
                <span
                  className={cn("block text-[0.8125rem] leading-snug", kept < pool.target ? "text-warn" : "text-soft")}
                >
                  {total < pool.target
                    ? `of ${formatNum(total)}`
                    : kept < pool.target
                      ? "too few to win"
                      : `of ${formatNum(total)}`}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
