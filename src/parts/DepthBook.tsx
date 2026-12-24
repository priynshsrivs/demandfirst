import { allIn, depth, unitsOf, unitsWithin } from "@/data/pricing";
import type { Pool, Quote } from "@/data/types";
import { cn, formatINR, formatNum } from "@/lib/utils";
import { Tag } from "@/ui/icons";

/**
 * The pool as an order book. Each row is a price limit buyers set; the bar is how
 * many are still in at that price. Bids sit between the rows at what a buyer
 * would pay, so you can read off who stays and who drops out.
 */
export function DepthBook({
  pool,
  bids,
  names,
  compact,
}: {
  pool: Pool;
  bids: Quote[];
  names: Record<string, string>;
  compact?: boolean;
}) {
  const rows = depth(pool),
    total = unitsOf(pool),
    max = Math.max(total, pool.target);
  type Line =
    | { kind: "limit"; price: number; units: number; total: number }
    | { kind: "bid"; price: number; quote: Quote; kept: number };
  const lines: Line[] = [
    ...rows.map((r): Line => ({ kind: "limit", price: r.limit, units: r.units, total: r.total })),
    ...bids.map((q): Line => ({
      kind: "bid",
      price: allIn(q.price),
      quote: q,
      kept: unitsWithin(pool, allIn(q.price)),
    })),
  ].sort((a, b) => b.price - a.price || (a.kind === "limit" ? -1 : 1));
  if (!rows.length) return <p className="text-soft">No verified buyers yet, so there is nothing to price.</p>;
  return (
    <>
      <table className="w-full">
        <caption className="sr-only">Buyers still in at each price, with the current bids</caption>
        <thead>
          <tr className="text-left text-sm text-soft">
            <th scope="col" className="w-[5.5rem] pb-2 pr-3 font-medium sm:w-36">
              Buyer pays up to
            </th>
            <th scope="col" className="pb-2 font-medium">
              Still in at that price
            </th>
            {!compact && (
              <th scope="col" className="w-24 pb-2 text-right font-medium max-sm:hidden">
                New here
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) =>
            l.kind === "limit" ? (
              <tr key={`l${l.price}`}>
                <td className="num py-[0.3rem] pr-3 text-lg">{formatINR(l.price)}</td>
                <td className="py-[0.3rem]">
                  <span className="relative block h-9">
                    <span className="bar absolute inset-0 bg-tint">
                      <i
                        className={cn(
                          "absolute inset-0 origin-left transition-transform duration-700",
                          l.total >= pool.target ? "bg-strong" : "bg-rim",
                        )}
                        style={{ transform: `scaleX(${l.total / max})` }}
                      />
                    </span>
                    <span
                      aria-hidden
                      className="absolute -inset-y-[0.3rem] w-[3px] -translate-x-1/2 bg-accent dark:bg-ink"
                      style={{ left: `${(pool.target / max) * 100}%` }}
                    />
                    <span
                      className={cn(
                        "num absolute inset-y-0 grid place-items-center text-base",
                        l.total / max > 0.2
                          ? cn("left-3", l.total >= pool.target ? "text-on-strong" : "text-ink")
                          : "text-ink",
                      )}
                      style={l.total / max > 0.2 ? undefined : { left: `calc(${(l.total / max) * 100}% + 0.5rem)` }}
                    >
                      {formatNum(l.total)}
                    </span>
                  </span>
                </td>
                {!compact && (
                  <td className="num py-1 text-right text-lg text-soft max-sm:hidden">+{formatNum(l.units)}</td>
                )}
              </tr>
            ) : (
              <tr key={`b${l.quote.id}`}>
                <td colSpan={compact ? 2 : 3} className="py-1.5">
                  <span className="flex flex-wrap items-center gap-x-2 rounded-md bg-accent-tint px-3 py-2 leading-snug">
                    <Tag className="text-xl max-sm:hidden" />
                    <span className="font-semibold">
                      {names[l.quote.makerId] ?? "Bid"} bid <span className="num">{formatINR(l.quote.price)}</span>
                    </span>
                    <span className="text-soft">
                      buyers pay <span className="num text-ink">{formatINR(l.price)}</span>,{" "}
                      {l.kept >= pool.target ? (
                        `${formatNum(l.kept)} stay`
                      ) : (
                        <span className="text-warn">
                          only {formatNum(l.kept)} stay, {formatNum(pool.target)} needed
                        </span>
                      )}
                    </span>
                  </span>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      <p className="mt-3 flex items-center gap-2 text-[0.9375rem] text-soft">
        <span aria-hidden className="h-4 w-[3px] bg-accent dark:bg-ink" />
        <span>
          The line marks the target of <span className="num">{formatNum(pool.target)}</span>.
        </span>
      </p>
    </>
  );
}
