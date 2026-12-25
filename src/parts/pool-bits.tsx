import { Link } from "react-router-dom";
import { Product } from "@/ui/Product";
import { Countdown, Status, Tally, Tape } from "@/ui/bits";
import { ArrowRight } from "@/ui/icons";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { rankedOf } from "@/data/rules";
import { useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { useBump } from "@/lib/motion";
import { cn, formatINR, formatNum } from "@/lib/utils";

/** What a buyer pays now, on a marigold chip. The one number people look for first. */
export function PriceChip({ price, className }: { price: number; className?: string }) {
  return (
    <span
      ref={useBump<HTMLSpanElement>(price)}
      className={cn(
        "num inline-block rounded-md bg-accent px-2.5 py-1.5 text-xl font-bold leading-none text-on-accent",
        className,
      )}
    >
      {formatINR(price)}
    </span>
  );
}

/** One pool in the list. The first one gets the wide card. */
export function PoolCard({ pool, wide }: { pool: Pool; wide?: boolean }) {
  const best = useStore((s) => rankedOf(s, pool.id)[0]);
  const units = unitsOf(pool),
    bid = pool.award?.price ?? best?.quote.price;
  return (
    <li
      className={cn(
        "panel group relative grid content-start gap-4 p-3.5 transition-transform duration-200 hover:-translate-y-0.5 sm:p-4",
        wide
          ? "sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:items-center sm:gap-7 md:col-span-2"
          : "xs:grid-cols-[8.5rem_minmax(0,1fr)] xs:items-center lg:grid-cols-[11rem_minmax(0,1fr)]",
      )}
    >
      <Product
        icon={pool.icon}
        glide={`pool-${pool.id}`}
        eager={wide}
        sizes={wide ? "(min-width: 640px) 30rem, 90vw" : "(min-width: 416px) 11rem, 90vw"}
        crop={wide}
        className={wide ? "aspect-[5/4] w-full bg-accent" : "w-full max-xs:aspect-[2/1]"}
      />
      <div className={cn("min-w-0 px-1 pb-1 sm:pr-3", wide && "sm:py-3")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Status pool={pool} />
          {isOpen(pool) && <Countdown until={pool.closesAt} className="text-[0.9375rem] text-soft" />}
        </div>
        <h2 className={cn("mt-3", wide ? "display-2" : "display-3 text-[1.3rem]")}>
          <Link to={`/pools/${pool.id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {pool.title}
          </Link>
        </h2>
        {wide && <p className="mt-2 max-w-[54ch] text-soft">{pool.summary}</p>}
        <p className={cn("leading-tight", wide ? "mt-6" : "mt-3")}>
          <Tally className={cn("font-bold", wide ? "text-[2rem]" : "text-[1.4rem]")}>{formatNum(units)}</Tally>{" "}
          <span className="text-soft">
            {wide && "verified "}
            {pool.units}, target {formatNum(pool.target)}
          </span>
        </p>
        <Tape value={units} target={pool.target} unit={pool.units} className="mt-2.5" />
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[0.9375rem] text-soft">
          {bid ? (
            <>
              <PriceChip price={allIn(bid)} />
              {pool.award ? "each, final price" : "each, at the best bid"}
            </>
          ) : (
            <>
              No bids yet, up to <span className="num text-base text-ink">{formatINR(pool.ceiling)}</span>
            </>
          )}
          {wide && (
            <span className="ml-auto inline-flex items-center gap-1.5 font-semibold text-ink max-sm:hidden">
              See the order
              <ArrowRight />
            </span>
          )}
        </p>
      </div>
    </li>
  );
}
