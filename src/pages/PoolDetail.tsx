import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { guidePrice } from "@/data/catalog";
import { sizesOf } from "@/data/order-sheet";
import counts from "@/data/pool-counts.json";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { rankedOf } from "@/data/rules";
import { useSeat, useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { AskedFor, askedFor, PlaceBars } from "@/parts/asked";
import { BidTable } from "@/parts/bids";
import { DepthBook } from "@/parts/DepthBook";
import { JoinDialog, useJoin } from "@/parts/flows";
import { PriceChip } from "@/parts/pool-bits";
import { whenSeen } from "@/lib/motion";
import { useNow } from "@/lib/useNow";
import { cn, formatINR, formatNum, timeAgo } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Product } from "@/ui/Product";
import { Countdown, Empty, Figure, PageHead, Pair, Section, Status, Tape } from "@/ui/bits";
import { Check, ChevronLeft, Done, Search, Tag, X } from "@/ui/icons";

function Counted({ pool }: { pool: Pool }) {
  const rows: [string, string, number, boolean][] = [
    ["Confirmed by phone", "One code, one phone, one place in the pool", pool.via.otp, true],
    ["Confirmed by a ₹49 commitment", "Simulated here", pool.via.deposit, true],
    ["Phone not confirmed", "Waiting for a code", pool.excluded.unverified, false],
    ["Flagged", "Repeated phone, or a price limit below half of the guide price", pool.excluded.flagged, false],
  ];
  return (
    <table className="sheet-table">
      <caption className="sr-only">Which sign-ups count towards the target</caption>
      <thead>
        <tr>
          <th scope="col">Sign-ups</th>
          <th scope="col" className="r">
            People
          </th>
          <th scope="col" className="r">
            Counted
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, d, n, yes]) => (
          <tr key={k}>
            <td>
              <span className="font-medium">{k}</span>
              <span className="block text-[0.9375rem] leading-snug text-soft">{d}</span>
            </td>
            <td className="r num text-lg">{formatNum(n)}</td>
            <td className="r">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-semibold [&>svg]:text-[0.85em]",
                  yes ? "text-good" : "text-soft",
                )}
              >
                {yes ? <Check /> : <X />}
                {yes ? "Yes" : "No"}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Guide({ pool }: { pool: Pool }) {
  if (!pool.guide)
    return (
      <p className="max-w-[56ch] text-soft">
        Nobody has costed this yet. A price guide appears once a manufacturer has made something like it.
      </p>
    );
  const g = pool.guide;
  return (
    <table className="sheet-table snug">
      <caption className="sr-only">Guide price by order size</caption>
      <thead>
        <tr>
          <th scope="col">Order size</th>
          <th scope="col" className="r">
            Setup share
          </th>
          <th scope="col" className="r">
            Guide price
          </th>
          <th scope="col" className="r">
            Buyer would pay
          </th>
        </tr>
      </thead>
      <tbody>
        {g.at.map((n) => (
          <tr key={n}>
            <td className="num text-lg">{formatNum(n)}</td>
            <td className="r num text-lg text-soft max-[22.5rem]:text-base">{formatINR(Math.round(g.setup / n))}</td>
            <td className="r num text-lg max-[22.5rem]:text-base">{formatINR(guidePrice(g, n))}</td>
            <td className="r num text-lg max-[22.5rem]:text-base">{formatINR(allIn(guidePrice(g, n)))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A fresh page for each pool, so nothing typed for one order is carried to the next. */
export default function PoolPage() {
  const { id = "" } = useParams();
  return <PoolDetail key={id} id={id} />;
}

function PoolDetail({ id }: { id: string }) {
  const pool = useStore((s) => s.pools.find((p) => p.id === id));
  const best = useStore((s) => (pool ? rankedOf(s, pool.id)[0] : undefined));
  const bids = useStore((s) => s.quotes.filter((q) => q.poolId === id));
  const names = useStore((s) => Object.fromEntries(s.makers.map((m) => [m.id, m.name])));
  const mine = useStore((s) => s.memberships.find((m) => m.poolId === id));
  const activity = useStore((s) => s.activity.filter((a) => a.poolId === id).slice(0, 6));
  const now = useNow(30_000);
  const [joining, setJoining] = useState(false);
  const { join, dialog } = useJoin();
  const seat = useSeat(),
    makerId = useStore((s) => s.makerId);

  if (!pool)
    return (
      <div className="sheet-w pb-20">
        <PageHead title="Pool not found" />
        <div className="panel">
          <Empty
            icon={Search}
            title="This pool is not here any more"
            action={
              <ButtonLink to="/pools" kind="line">
                See all pools
              </ButtonLink>
            }
          >
            It may have been removed when the demo was reset.
          </Empty>
        </div>
      </div>
    );
  const units = unitsOf(pool),
    open = isOpen(pool, now),
    sample = pool.status === "delivered",
    bid = pool.award?.price ?? best?.quote.price;
  return (
    <div className="sheet-w pb-16">
      <Link
        to="/pools"
        className="-ml-2 mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-soft hover:bg-tint hover:text-ink"
      >
        <ChevronLeft />
        All pools
      </Link>
      <div
        ref={whenSeen}
        className="part panel mt-2 grid gap-x-10 gap-y-6 p-3.5 sm:p-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <Product
          icon={pool.icon}
          glide={`pool-${pool.id}`}
          eager
          sizes="(min-width: 768px) 32rem, 92vw"
          className={cn(
            "w-full max-md:aspect-[4/3] md:aspect-auto md:min-h-full",
            pool.id === "vit-hoodie" && "bg-accent",
          )}
        />
        <div className="cascade self-center px-1.5 pb-2 md:py-5 md:pr-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Status pool={pool} />
            {open && <Countdown until={pool.closesAt} className="text-soft" />}
          </div>
          <h1 className="display-2 mt-4 max-w-[18ch]">{pool.title}</h1>
          <p className="mt-3 max-w-[58ch] text-soft">{pool.summary}</p>
          {bid && (
            <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-soft">
              <PriceChip price={allIn(bid)} className="text-[1.75rem]" />
              {pool.award ? "each, the final price" : "each, at the best bid so far"}
            </p>
          )}
          <dl className="mt-6 grid grid-cols-3 gap-x-5 sm:flex sm:gap-x-10">
            <Figure value={formatNum(units)}>verified {pool.units}</Figure>
            <Figure value={formatINR(pool.ceiling)}>price ceiling, fee included</Figure>
            <Figure value={pool.award ? formatINR(pool.award.price) : best ? formatINR(best.quote.price) : "None"}>
              {pool.award ? "accepted bid" : "best bid so far"}
            </Figure>
          </dl>
          <Tape value={units} target={pool.target} unit={pool.units} className="mt-5" />
          <p className="mt-2 text-[0.9375rem] text-soft">
            Target {formatNum(pool.target)}.
            {sample
              ? ""
              : pool.award
                ? " Reached, and a bid was accepted."
                : units >= pool.target
                  ? " Reached, so a bid can be accepted."
                  : ` ${formatNum(pool.target - units)} more needed before a bid can be accepted.`}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {mine ? (
              <>
                <p className="mr-1 flex items-center gap-2 font-semibold">
                  <Done className="text-2xl text-good [--duo:var(--good-tint)]" />
                  You are in this pool.
                </p>
                <ButtonLink to="/buyer" kind="line">
                  See your order
                </ButtonLink>
              </>
            ) : open && seat.buyer ? (
              <Button size="lg" className="max-sm:w-full" onClick={() => setJoining(true)}>
                Join this pool
              </Button>
            ) : null}
            {open && seat.maker && (
              <ButtonLink
                to="/maker"
                kind={mine ? "quiet" : seat.buyer ? "line" : "solid"}
                size={mine ? "md" : "lg"}
                className={mine ? "" : "max-sm:w-full"}
              >
                Bid as a manufacturer
              </ButtonLink>
            )}
          </div>
        </div>
      </div>

      <Section
        title="Bids"
        tour="bids"
        note="The best ranked bid that still keeps enough buyers wins. Price counts 65%, rating 20% and delivery time 15%."
      >
        {bids.length ? (
          <BidTable pool={pool} mine={makerId} />
        ) : (
          <Empty icon={Tag} title="No bids yet">
            Manufacturers can bid at any time. A bid can be accepted once the target is reached.
          </Empty>
        )}
      </Section>
      <Section
        title="Who stays at each price"
        tour="book"
        note="Every buyer sets the most they would pay. A lower bid keeps more of them."
      >
        <DepthBook pool={pool} bids={sample ? [] : bids} names={names} />
      </Section>
      {askedFor(pool.id).length > 0 && (
        <Section
          title="What they asked for"
          note={`Read from the ${formatNum(counts.find((c) => c.id === pool.id)!.verified)} counted messages this demo starts with.${sizesOf(pool.id) ? " A factory needs the size split before it can cut." : ""}`}
        >
          <AskedFor pool={pool} />
        </Section>
      )}
      <Pair>
        <Section title="Who is counted" note="People who are not counted never reach a manufacturer’s numbers.">
          <Counted pool={pool} />
        </Section>
        <Section title="Price guide" note="Sample figures. Setup is paid once, so each share falls as the order grows.">
          <Guide pool={pool} />
        </Section>
        {pool.spec.length > 0 && (
          <Section title="Specification">
            <table className="sheet-table">
              <caption className="sr-only">What will be made</caption>
              <tbody>
                {pool.spec.map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row" className="w-32 text-soft!">
                      {k}
                    </th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}
        <Section title="Where they are">
          <PlaceBars places={pool.places} unit={pool.units} />
        </Section>
      </Pair>
      {activity.length > 0 && (
        <Section title="Recent">
          <ul className="divide-y divide-line">
            {activity.map((a) => (
              <li
                key={a.id}
                className="flex items-baseline justify-between gap-6 py-3 leading-snug first:pt-0 last:pb-0"
              >
                <span>{a.text}</span>
                <span className="shrink-0 text-[0.9375rem] text-soft">{timeAgo(a.at, now)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {joining && (
        <JoinDialog
          pool={pool}
          onClose={() => setJoining(false)}
          onReady={(d) => {
            setJoining(false);
            join(pool.id, d);
          }}
        />
      )}
      {dialog}
    </div>
  );
}
