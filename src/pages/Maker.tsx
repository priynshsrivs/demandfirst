import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { allIn, feeOn, isOpen, maxBid, orderValue, unitsAt, unitsOf } from "@/data/pricing";
import { priceToWin, rankQuotes } from "@/data/ranking";
import { rankedOf } from "@/data/rules";
import { api, useStore } from "@/data/store";
import type { Pool, Quote } from "@/data/types";
import { useTourView } from "@/demo/context";
import { AskedFor, askedFor } from "@/parts/asked";
import { BidTable } from "@/parts/bids";
import { DepthBook } from "@/parts/DepthBook";
import { ceilingNote } from "@/parts/flows";
import { SeatNotice } from "@/parts/live";
import { cn, formatINR, formatNum } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Field";
import { Factory, Lower, Tray, Trophy } from "@/ui/icons";
import { Product } from "@/ui/Product";
import { Countdown, Empty, Figure, PageHead, Section, Status, Tape } from "@/ui/bits";
import { toast } from "@/ui/toast";

function BidDialog({ pool, preset, onClose }: { pool: Pool; preset?: number; onClose: () => void }) {
  const makerId = useStore((s) => s.makerId),
    makers = useStore((s) => s.makers),
    quotes = useStore((s) => s.quotes.filter((q) => q.poolId === pool.id));
  const names = Object.fromEntries(makers.map((m) => [m.id, m.name]));
  const mine = quotes.find((q) => q.makerId === makerId),
    others = quotes.filter((q) => q.makerId !== makerId);
  const top = maxBid(pool.ceiling);
  const [days, setDays] = useState(String(mine?.days ?? 12));
  const base: Omit<Quote, "price"> = {
    id: mine?.id ?? "preview",
    poolId: pool.id,
    makerId,
    days: Number(days) || 12,
    note: "",
    at: Date.now(),
    history: [],
  };
  const win = priceToWin(base, others, makers, mine ? mine.price - 1 : top);
  const [price, setPrice] = useState(String(preset ?? win ?? (mine ? mine.price - 1 : top)));
  const [note, setNote] = useState(mine?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = Number(price),
    good = Number.isInteger(p) && p > 0 && allIn(p) <= pool.ceiling;
  const preview: Quote | null = good ? { ...base, price: p } : null;
  const rank = preview ? rankQuotes([...others, preview], makers).find((r) => r.maker.id === makerId)?.rank : null;
  const kept = good ? unitsAt(pool, p) : 0;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.submitQuote(pool.id, { price: p, days: Number(days), note });
      toast.success(
        `Bid placed at ${formatINR(p)}`,
        rank === 1 ? "You rank first. A rival may answer." : `You rank #${rank}.`,
      );
      onClose();
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={mine ? "Lower your bid" : "Place a bid"}
      intro={`${pool.title}, ${formatNum(unitsOf(pool))} verified ${pool.units}`}
      onClose={onClose}
      width="46rem"
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1.4fr]">
          <Input
            label={`Price per ${pool.unit}`}
            prefix="₹"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value.replace(/[^\d]/g, ""));
              setError(null);
            }}
            inputMode="numeric"
            inputClass="num text-xl"
            hint={mine ? `Below ${formatINR(mine.price)}` : `Up to ${formatINR(top)}`}
          />
          <Input
            label="Days to deliver"
            value={days}
            onChange={(e) => {
              setDays(e.target.value.replace(/[^\d]/g, ""));
              setError(null);
            }}
            inputMode="numeric"
            inputClass="num text-xl"
            hint={mine ? `${mine.days} or fewer` : "3 to 60"}
          />
          <Input
            label="What is included"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
            hint="Optional"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 font-medium text-bad">
            {error}
          </p>
        )}
        <dl
          className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 rounded-lg bg-tint px-5 py-4 sm:grid-cols-4"
          aria-live="polite"
        >
          <Figure value={rank ? `#${rank}` : "n/a"}>your rank at this price</Figure>
          <Figure value={good ? formatINR(allIn(p)) : "n/a"}>each buyer pays</Figure>
          <Figure
            value={
              good ? (
                <span className={cn(unitsOf(pool) >= pool.target && kept < pool.target && "text-warn")}>
                  {formatNum(kept)}
                </span>
              ) : (
                "n/a"
              )
            }
          >
            buyers who stay
          </Figure>
          <Figure value={good ? formatINR(orderValue({ price: p }, kept)) : "n/a"}>order value to you</Figure>
        </dl>
        <p className="mt-3 text-soft">
          {!good && price ? (
            ceilingNote(pool)
          ) : kept < pool.target && unitsOf(pool) >= pool.target ? (
            `Too few buyers stay at this price. The order needs ${formatNum(pool.target)}.`
          ) : win ? (
            <>
              To rank first with {base.days}-day delivery, bid{" "}
              <button type="button" className="link num text-base" onClick={() => setPrice(String(win))}>
                {formatINR(win)}
              </button>{" "}
              or less.
            </>
          ) : (
            "You cannot rank first at this delivery time. Offer a faster date or a lower price."
          )}
        </p>
        <Button type="submit" size="lg" className="mt-5 w-full sm:w-auto" disabled={busy}>
          {mine ? "Lower bid" : "Place bid"}
          {good ? ` at ${formatINR(p)}` : ""}
        </Button>
      </form>
      <div className="mt-8">
        <h3 className="display-4 mb-3">How the ranking would look</h3>
        <BidTable pool={pool} mine={makerId} extra={preview ?? undefined} />
        <details className="mt-5">
          <summary className="link inline-block">Show who stays at each price</summary>
          <div className="mt-3">
            <DepthBook
              pool={pool}
              bids={preview ? [...others, preview] : quotes}
              names={{ ...names, [makerId]: "Your" }}
              compact
            />
          </div>
        </details>
        {askedFor(pool.id).length > 0 && (
          <details className="mt-3">
            <summary className="link inline-block">Show what they asked for</summary>
            <div className="mt-4">
              <AskedFor pool={pool} />
            </div>
          </details>
        )}
      </div>
    </Dialog>
  );
}

function OrderRow({ pool, onBid }: { pool: Pool; onBid: () => void }) {
  const makerId = useStore((s) => s.makerId);
  const ranked = useStore((s) => rankedOf(s, pool.id));
  const mine = ranked.find((r) => r.maker.id === makerId),
    best = ranked[0],
    units = unitsOf(pool);
  return (
    <li className="panel grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-4 p-4 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-x-6 sm:p-5 lg:grid-cols-[11rem_minmax(0,1fr)_auto]">
      <Product
        icon={pool.icon}
        glide={`pool-${pool.id}`}
        sizes="11rem"
        className="w-full sm:row-span-2 lg:row-span-1"
      />
      <div className="min-w-0 self-center max-sm:contents">
        <div className="max-sm:self-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <Status pool={pool} />
            <Countdown until={pool.closesAt} className="text-[0.9375rem] text-soft" />
          </div>
          <h3 className="display-3 mt-2">
            <Link to={`/pools/${pool.id}`} className="hover:underline">
              {pool.title}
            </Link>
          </h3>
        </div>
        <div className="max-sm:col-span-2">
          <Tape value={units} target={pool.target} unit={pool.units} className="max-w-xl sm:mt-4" />
          <dl className="mt-4 flex flex-wrap gap-x-9 gap-y-3">
            <Figure value={formatNum(units)}>verified, target {formatNum(pool.target)}</Figure>
            <Figure value={best ? formatINR(best.quote.price) : "None"}>best bid</Figure>
            {mine && (
              <Figure
                value={
                  <>
                    {formatINR(mine.quote.price)}{" "}
                    <span className={cn("text-lg", mine.rank === 1 ? "text-good" : "text-warn")}>#{mine.rank}</span>
                  </>
                }
              >
                your bid and rank
              </Figure>
            )}
          </dl>
        </div>
      </div>
      <div className="self-center max-sm:col-span-2 sm:col-start-2 lg:col-start-3 lg:pr-2">
        <Button
          kind={mine ? "line" : "solid"}
          size={mine ? "md" : "lg"}
          className="max-sm:w-full lg:min-w-28"
          onClick={onBid}
          aria-label={`${mine ? "Lower your bid" : "Bid"} on ${pool.title}`}
        >
          {mine ? (
            <>
              <Lower />
              Lower your bid
            </>
          ) : (
            "Bid"
          )}
        </Button>
      </div>
    </li>
  );
}

export default function Maker() {
  const maker = useStore((s) => s.makers.find((m) => m.id === s.makerId));
  const open = useStore((s) => s.pools.filter((p) => isOpen(p)));
  const won = useStore((s) =>
    s.pools.filter((p) => p.award && s.quotes.find((q) => q.id === p.award!.quoteId)?.makerId === s.makerId),
  );
  const lost = useStore((s) =>
    s.pools.filter(
      (p) =>
        p.award &&
        p.status === "awarded" &&
        s.quotes.some((q) => q.poolId === p.id && q.makerId === s.makerId) &&
        s.quotes.find((q) => q.id === p.award!.quoteId)?.makerId !== s.makerId,
    ),
  );
  const [bidding, setBidding] = useState<{ id: string; preset?: number } | null>(null);
  const pool = open.find((p) => p.id === bidding?.id);
  const view = useTourView();
  useEffect(() => {
    setBidding(view?.bid ? { id: view.bid.poolId, preset: view.bid.price } : null);
  }, [view]);
  if (!maker)
    return (
      <div className="sheet-w min-h-[60vh] pb-16">
        <PageHead title="Bid on orders that already have buyers">
          Manufacturers see how many verified buyers want something and what they would pay. They never see who the
          buyers are.
        </PageHead>
        <SeatNotice need="maker" />
      </div>
    );
  return (
    <div className="sheet-w pb-16">
      <PageHead
        title="Bid on orders that already have buyers"
        actions={
          <ButtonLink to="/pools" kind="line">
            All pools
          </ButtonLink>
        }
      >
        You are {maker.name} of {maker.city}, rated {maker.rating}. You see how many verified buyers want something and
        what they would pay. You never see who they are.
      </PageHead>
      <Section
        title="Open orders"
        tour="orders"
        bare
        note="Bids only go down. The price includes delivery to campus. Your rank updates as rivals answer."
      >
        {open.length ? (
          <ul className="cascade space-y-4">
            {open.map((p) => (
              <OrderRow key={p.id} pool={p} onBid={() => setBidding({ id: p.id })} />
            ))}
          </ul>
        ) : (
          <div className="panel">
            <Empty icon={Factory} title="No open orders">
              Every pool has closed or been awarded. Reset the demo to start again.
            </Empty>
          </div>
        )}
      </Section>
      {(won.length > 0 || lost.length > 0) && (
        <Section title="Decided">
          <ul className="space-y-6">
            {won.map((p) => (
              <li key={p.id} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4">
                <span className="grid size-12 place-items-center rounded-full bg-accent-tint text-[1.6rem]">
                  <Trophy />
                </span>
                <div>
                  <p className="font-semibold">You won {p.title}</p>
                  <p className="mt-0.5 text-soft">
                    {formatNum(p.award!.units)} {p.units} at {formatINR(p.award!.price)}, worth{" "}
                    <span className="num text-base text-ink">
                      {formatINR(orderValue({ price: p.award!.price }, p.award!.units))}
                    </span>{" "}
                    to you. Buyers pay the {formatINR(feeOn(p.award!.price))} fee on top.
                  </p>
                </div>
              </li>
            ))}
            {lost.map((p) => (
              <li key={p.id} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4">
                <span className="grid size-12 place-items-center rounded-full bg-tint text-[1.6rem]">
                  <Tray />
                </span>
                <div>
                  <p className="font-semibold">{p.title} went to another bid</p>
                  <p className="mt-0.5 text-soft">Accepted at {formatINR(p.award!.price)}.</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {pool && <BidDialog key={pool.id} pool={pool} preset={bidding?.preset} onClose={() => setBidding(null)} />}
    </div>
  );
}
