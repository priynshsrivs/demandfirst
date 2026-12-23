import { Link } from "react-router-dom";
import { Flat } from "@/ui/Flat";
import { Countdown, Status, Tape } from "@/ui/bits";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { rankedOf } from "@/data/rules";
import { useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { formatINR, formatNum } from "@/lib/utils";

export const notCounted = (p: Pool) => p.excluded.unverified + p.excluded.flagged;

/** One pool in a list: drawing, tape, and the three figures people compare. */
export function PoolRow({ pool, children }: { pool: Pool; children?: React.ReactNode }) {
  const best = useStore((s) => rankedOf(s, pool.id)[0]);
  const units = unitsOf(pool);
  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-4 border-t border-edge py-6 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-x-7 lg:grid-cols-[6.5rem_minmax(0,1.25fr)_minmax(0,1fr)]">
      <Flat icon={pool.icon} className="size-16 sm:size-26 lg:row-span-1" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Status pool={pool} />
          {isOpen(pool) && <Countdown until={pool.closesAt} className="text-sm text-soft" />}
        </div>
        <h2 className="display-3 mt-2">
          <Link to={`/pools/${pool.id}`} className="decoration-2 underline-offset-4 hover:underline">
            {pool.title}
          </Link>
        </h2>
        <p className="mt-1.5 max-w-[54ch] text-[0.9375rem] text-soft max-sm:hidden">{pool.summary}</p>
      </div>
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <div className="flex items-baseline justify-between gap-3">
          <p>
            <span className="num text-2xl font-bold">{formatNum(units)}</span>{" "}
            <span className="text-sm text-soft">
              verified {pool.units}, target {formatNum(pool.target)}
            </span>
          </p>
        </div>
        <Tape value={units} target={pool.target} unit={pool.units} className="mt-2" />
        <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1 text-sm text-soft">
          <div className="flex items-baseline gap-1.5">
            <dt>Ceiling</dt>
            <dd className="num text-base text-ink">{formatINR(pool.ceiling)}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>{pool.award ? "Accepted bid" : "Best bid"}</dt>
            <dd className="num text-base text-ink">
              {pool.award ? formatINR(pool.award.price) : best ? formatINR(best.quote.price) : "none yet"}
            </dd>
          </div>
          {best && (
            <div className="flex items-baseline gap-1.5">
              <dt>Buyer pays</dt>
              <dd className="num text-base text-ink">{formatINR(allIn(pool.award?.price ?? best.quote.price))}</dd>
            </div>
          )}
        </dl>
        {children}
      </div>
    </li>
  );
}
