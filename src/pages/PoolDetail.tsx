import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { guidePrice } from "@/data/catalog";
import { sizesOf } from "@/data/order-sheet";
import counts from "@/data/pool-counts.json";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { rankedOf } from "@/data/rules";
import { useSeat, useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { Garment } from "@/landing/art";
import { AskedFor, askedFor, PlaceBars } from "@/parts/asked";
import { BidTable } from "@/parts/bids";
import { DepthBook } from "@/parts/DepthBook";
import { JoinDialog, useJoin } from "@/parts/flows";
import { useNow } from "@/lib/useNow";
import { formatINR, formatNum, timeAgo } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Flat } from "@/ui/Flat";
import { Countdown, Empty, Figure, PageHead, Section, Status, Tape } from "@/ui/bits";

function Counted({ pool }: { pool: Pool }) {
  const rows: [string, string, number, boolean][] = [
    ["Confirmed by phone", "One code, one phone, one place in the pool", pool.via.otp, true],
    ["Confirmed by a ₹49 commitment", "Simulated here", pool.via.deposit, true],
    ["Phone not confirmed", "Waiting for a code", pool.excluded.unverified, false],
    ["Flagged", "Repeated phone, or a price limit below half of the guide price", pool.excluded.flagged, false],
  ];
  return (
    <table className="sheet-table max-w-2xl">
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
              {k}
              <span className="block text-sm text-soft">{d}</span>
            </td>
            <td className="r num text-lg">{formatNum(n)}</td>
            <td className={yes ? "r font-medium text-good" : "r text-soft"}>{yes ? "Yes" : "No"}</td>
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
    <table className="sheet-table max-w-xl">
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
            <td className="r num text-lg text-soft">{formatINR(Math.round(g.setup / n))}</td>
            <td className="r num text-lg">{formatINR(guidePrice(g, n))}</td>
            <td className="r num text-lg">{formatINR(allIn(guidePrice(g, n)))}</td>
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
        <Empty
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
    );
  const units = unitsOf(pool),
    open = isOpen(pool, now),
    sample = pool.status === "delivered";
  return (
    <div className="sheet-w pb-16">
      <Link to="/pools" className="mt-6 inline-flex min-h-9 items-center gap-1 text-sm text-soft hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden />
        All pools
      </Link>
      <div className="grid gap-x-12 gap-y-7 pb-10 pt-3 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="self-center">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <Status pool={pool} />
            {open && <Countdown until={pool.closesAt} className="text-sm text-soft" />}
          </div>
          <h1 className="display-2 mt-3 max-w-[18ch]">{pool.title}</h1>
          <p className="mt-3 max-w-[58ch] text-soft">{pool.summary}</p>
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:gap-x-12">
            <Figure size="lg" value={formatNum(units)}>
              verified {pool.units}
            </Figure>
            <Figure size="lg" value={formatINR(pool.ceiling)}>
              price ceiling, fee included
            </Figure>
            <Figure
              size="lg"
              value={pool.award ? formatINR(pool.award.price) : best ? formatINR(best.quote.price) : "None"}
            >
              {pool.award ? "accepted bid" : "best bid so far"}
            </Figure>
          </dl>
          <Tape value={units} target={pool.target} unit={pool.units} className="mt-6 max-w-2xl" />
          <p className="mt-2 text-sm text-soft">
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
                <p className="font-medium">You are in this pool.</p>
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
        <div className="max-md:order-first max-md:max-w-52">
          {pool.id === "vit-hoodie" ? (
            <Garment
              layer="hoodie"
              eager
              sizes="21rem"
              alt="The hoodie: navy, with VIT embroidered across the chest."
              className="h-auto w-full"
            />
          ) : (
            <Flat icon={pool.icon} className="h-auto w-full" />
          )}
        </div>
      </div>

      <Section
        title="Bids"
        tour="bids"
        note="Ranked 65% on price, 20% on rating, 15% on delivery time. The best ranked bid that still keeps enough buyers wins."
      >
        {bids.length ? (
          <BidTable pool={pool} mine={makerId} />
        ) : (
          <Empty title="No bids yet">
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
      {pool.spec.length > 0 && (
        <Section title="Specification">
          <table className="sheet-table max-w-2xl">
            <caption className="sr-only">What will be made</caption>
            <tbody>
              {pool.spec.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row" className="w-36">
                    {k}
                  </th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
      {askedFor(pool.id).length > 0 && (
        <Section
          title="What they asked for"
          note={`Read from the ${formatNum(counts.find((c) => c.id === pool.id)!.verified)} counted messages this demo starts with.${sizesOf(pool.id) ? " A factory needs the size split before it can cut." : ""}`}
        >
          <AskedFor pool={pool} />
        </Section>
      )}
      <Section title="Who is counted" note="Listed people who are not counted never reach a manufacturer’s numbers.">
        <Counted pool={pool} />
      </Section>
      <Section title="Where they are">
        <PlaceBars places={pool.places} unit={pool.units} />
      </Section>
      <Section
        title="Price guide"
        note="Sample figures. Setup is paid once, so each unit’s share falls as the order grows."
      >
        <Guide pool={pool} />
      </Section>
      {activity.length > 0 && (
        <Section title="Recent">
          <ul className="max-w-2xl">
            {activity.map((a) => (
              <li
                key={a.id}
                className="flex items-baseline justify-between gap-6 border-b border-line py-2.5 text-[0.9375rem] last:border-0"
              >
                <span>{a.text}</span>
                <span className="shrink-0 text-sm text-soft">{timeAgo(a.at, now)}</span>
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
