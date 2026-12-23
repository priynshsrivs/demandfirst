import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Minus } from "lucide-react";
import { extractAttributes, textProblem } from "@/ai/attributes";
import { preloadModel } from "@/ai/engine";
import { onlyRefused, type MatchResult } from "@/ai/match";
import { orderSizes, sizesOf, withSize } from "@/data/order-sheet";
import { PLACE_NAMES, type PlaceName } from "@/data/places";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { FLAG_TEXT } from "@/data/risk";
import { dues, MAX_TEXT, rankedOf } from "@/data/rules";
import { api, useMode, useStore } from "@/data/store";
import type { Demand, Membership, Pool } from "@/data/types";
import { useTourView } from "@/demo/context";
import { DemandMap } from "@/parts/DemandMap";
import { PayDialog, ReceiptView, SizeSelect, useJoin } from "@/parts/flows";
import { SeatNotice } from "@/parts/live";
import { AlsoNamed, Differs, ModelStatus, Nearest, ScoreSum, useMatcher, WhatIfs } from "@/parts/match";
import { cn, formatINR, formatNum } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Input, Select, Textarea } from "@/ui/Field";
import { Flat } from "@/ui/Flat";
import { Empty, Loading, PageHead, Problem, Section, Tape } from "@/ui/bits";
import { toast } from "@/ui/toast";

const EXAMPLES: { text: string; limit: number; place: PlaceName }[] = [
  { text: "Navy VIT hoodie with embroidered logo, size L, under ₹800", limit: 800, place: "VIT Vellore" },
  { text: "garam pullover chahiye college ke naam ke saath, XL", limit: 750, place: "VIT Bhopal" },
  { text: "Steel water bottle that keeps drinks cold, with our campus logo", limit: 420, place: "VIT Chennai" },
  { text: "Foldable study lamp with USB charging for hostel rooms", limit: 900, place: "VIT Vellore" },
];

/** What the buyer would pay right now, and whether their limit covers it. */
function PriceLine({ pool, limit }: { pool: Pool; limit: number }) {
  const best = useStore((s) => rankedOf(s, pool.id)[0]);
  if (!best)
    return <p className="text-[0.9375rem] text-soft">No bids yet. You would hear the price before paying anything.</p>;
  const pays = allIn(best.quote.price);
  return (
    <p className="text-[0.9375rem]">
      At the best bid so far you would pay <span className="num text-lg font-bold">{formatINR(pays)}</span>.{" "}
      {pays <= limit ? (
        <span className="text-soft">That is inside your {formatINR(limit)} limit.</span>
      ) : (
        <span className="text-warn">
          That is above your {formatINR(limit)} limit, so you would be released and owe nothing.
        </span>
      )}
    </p>
  );
}

function Result({
  demand,
  result,
  onJoin,
}: {
  demand: Demand;
  result: MatchResult;
  onJoin: (poolId: string, demandId: string) => void;
}) {
  const go = useNavigate();
  const pool = useStore((s) => s.pools.find((p) => p.id === (result.match ?? result.scores[0])?.poolId));
  const member = useStore((s) => s.memberships.find((m) => m.poolId === pool?.id));
  const start = async () => {
    try {
      const p = await api.createPool(demand.id);
      toast.success("Your pool is open", `${p.title}. It needs ${formatNum(p.target)} verified buyers.`);
      void go(`/pools/${p.id}`);
    } catch (e) {
      toast.error("Could not start the pool", (e as Error).message);
    }
  };
  const [size, setSize] = useState(""),
    [sizeError, setSizeError] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const close = result.scores[0],
    refused = onlyRefused(result);
  const unsized = !!pool && !!sizesOf(pool.id) && !orderSizes(demand.text, pool.id).length;
  const joinIt = async (poolId: string) => {
    if (!unsized) return onJoin(poolId, demand.id);
    if (!size) return setSizeError("Choose a size.");
    try {
      onJoin(
        poolId,
        (
          await api.postDemand({
            text: withSize(demand.text, size),
            limit: demand.limit,
            qty: demand.qty,
            place: demand.place,
          })
        ).id,
      );
    } catch (e) {
      toast.error("Could not join", (e as Error).message);
    }
  };
  useEffect(() => {
    if (sizeError) card.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [sizeError]);
  return (
    <div className="enter" data-tour="match">
      {result.match && pool ? (
        <div ref={card} className="border border-ink bg-surface p-5 sm:p-6">
          <p className="flex items-baseline gap-2 font-medium text-good">
            <Check className="size-5 self-center" aria-hidden />
            Match, score <span className="num text-lg">{result.match.score.toFixed(2)}</span>
          </p>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_5rem] gap-5 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <div>
              <h2 tabIndex={-1} className="display-2 text-[clamp(1.9rem,1.5rem+1.6vw,2.7rem)]">
                {formatNum(pool.buyers)} people want this too.
              </h2>
              <p className="mt-2 text-soft">
                <Link to={`/pools/${pool.id}`} className="link">
                  {pool.title}
                </Link>
                , target {formatNum(pool.target)} {pool.units}
              </p>
            </div>
            <Flat icon={pool.icon} className="h-auto w-full" />
          </div>
          <Tape value={unitsOf(pool)} target={pool.target} unit={pool.units} className="mb-4 mt-4" />
          <PriceLine pool={pool} limit={demand.limit} />
          <AlsoNamed result={result} className="mt-2 text-[0.9375rem]" />
          <Differs text={demand.text} poolId={pool.id} className="mt-4">
            {!member && (
              <>
                Join if that is fine, or{" "}
                <button type="button" className="link" onClick={() => void start()}>
                  start a pool of your own
                </button>
                .
              </>
            )}
          </Differs>
          {unsized && !member && (
            <SizeSelect
              poolId={pool.id}
              value={size}
              onChange={(s) => {
                setSize(s);
                setSizeError(null);
              }}
              error={sizeError}
              className="mt-5 w-40"
            />
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2.5 max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1">
            {member ? (
              <p className="flex items-center gap-2 font-medium">
                <Check className="size-5 text-good" aria-hidden />
                You are in this pool
              </p>
            ) : (
              <Button size="lg" onClick={() => void joinIt(pool.id)}>
                Join with {demand.qty} {demand.qty > 1 ? pool.units : pool.unit}
              </Button>
            )}
            <ButtonLink to={`/pools/${pool.id}`} kind="line" size={member ? "md" : "lg"}>
              See the pool
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="border border-ink bg-surface p-5 sm:p-6">
          <p className="flex items-center gap-2 font-medium text-soft">
            <Minus className="size-5" aria-hidden />
            No match
          </p>
          <h2 tabIndex={-1} className="display-2 mt-3 text-[clamp(1.9rem,1.5rem+1.6vw,2.7rem)]">
            {refused ? "That is what you do not want." : "You are the first to ask."}
          </h2>
          <p className="mt-2 max-w-[52ch] text-soft">
            {refused ? (
              <>You turned down {refused} and named nothing else. Write what you would like instead.</>
            ) : pool && close ? (
              <>
                The closest pool is {pool.title}, at <span className="num text-ink">{close.score.toFixed(2)}</span>. A
                match needs {result.threshold.toFixed(2)}.
              </>
            ) : (
              "There are no open pools to compare with."
            )}
          </p>
          {!refused && (
            <>
              <div className="mt-5">
                <Button size="lg" onClick={() => void start()} disabled={!!demand.poolId}>
                  Start a pool
                </Button>
              </div>
              <p className="mt-3 text-sm text-soft">
                Your first few words become the pool’s public title. Do not put personal details in them.
              </p>
            </>
          )}
        </div>
      )}
      <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
        <div>
          <h3 className="display-4 mb-1">Why</h3>
          <ScoreSum result={result} />
        </div>
        <div className="space-y-8">
          <div>
            <h3 className="display-4 mb-3">What would change the answer</h3>
            <WhatIfs result={result} />
          </div>
          <div>
            <h3 className="display-4 mb-1">Closest messages</h3>
            <Nearest result={result} n={3} />
          </div>
        </div>
      </div>
      <div className="mt-8 max-w-xl">
        <h3 className="display-4 mb-3">Where yours landed</h3>
        <DemandMap
          landing={{
            key: demand.id,
            at: result.at,
            neighbours: result.neighbours.map((n) => n.i),
            poolId: result.match?.poolId ?? null,
          }}
        />
      </div>
    </div>
  );
}

function Mine({ m, onVerify }: { m: Membership; onVerify: () => void }) {
  const pool = useStore((s) => s.pools.find((p) => p.id === m.poolId));
  const d = useStore((s) => dues(s, m));
  const text = useStore((s) => s.demands.find((x) => x.id === m.demandId)?.text ?? "");
  const via = useStore((s) => s.you.via);
  const [paying, setPaying] = useState(false);
  if (!pool) return null;
  const sizes = orderSizes(text, pool.id);
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-5 border-t border-edge py-6 first:border-t-0 first:pt-0 sm:grid-cols-[5rem_minmax(0,1fr)]">
      <Flat icon={pool.icon} className="h-auto w-full" />
      <div>
        <h3 className="display-4 text-xl">
          <Link to={`/pools/${pool.id}`} className="hover:underline">
            {pool.title}
          </Link>
        </h3>
        <p className="mt-1 text-[0.9375rem] text-soft">
          {m.qty} {m.qty > 1 ? pool.units : pool.unit}
          {sizes.length > 0 && `, size ${sizes.join(" and ")},`} to {m.place}, at most {formatINR(m.limit)} each
        </p>
      </div>
      <div className="mt-3 max-sm:col-span-2 sm:col-start-2">
        {d.state === "paid" && m.paid ? (
          <ReceiptView receipt={m.paid} deposit={via === "deposit"} />
        ) : d.state === "due" ? (
          <>
            <p className="mb-3">
              Accepted at {formatINR(d.unitPrice!)}. You pay{" "}
              <span className="num text-xl font-bold">{formatINR(d.total!)}</span>, fee included.
            </p>
            <Button onClick={() => setPaying(true)}>Review and pay</Button>
          </>
        ) : d.state === "released" ? (
          <p>The accepted price is above your limit. You are released and owe nothing.</p>
        ) : d.state === "not-counted" ? (
          <p>This sign-up was never confirmed, so it is not part of the order. You owe nothing.</p>
        ) : m.standing === "verified" ? (
          <p className="flex items-center gap-2">
            <Check className="size-5 text-good" aria-hidden />
            Counted.{" "}
            {isOpen(pool)
              ? "Waiting for a bid to be accepted."
              : "This pool has closed without an order, so you owe nothing."}
          </p>
        ) : m.standing === "unverified" ? (
          <>
            <p className="mb-3 text-warn">Listed, but not counted yet.</p>
            <Button size="sm" onClick={onVerify}>
              Confirm it is you
            </Button>
          </>
        ) : (
          <p className="text-warn">Listed, not counted: {FLAG_TEXT[m.standing].toLowerCase()}.</p>
        )}
      </div>
      {paying && <PayDialog pool={pool} m={m} onClose={() => setPaying(false)} />}
    </li>
  );
}

export default function Buyer() {
  const [text, setText] = useState(""),
    [limit, setLimit] = useState(""),
    [qty, setQty] = useState("1"),
    [place, setPlace] = useState<PlaceName>("VIT Vellore");
  const [errors, setErrors] = useState<{ text?: string; limit?: string }>({});
  const [demand, setDemand] = useState<Demand | null>(null);
  const { phase, run, clear } = useMatcher();
  const { join, verify, dialog } = useJoin();
  const memberships = useStore((s) => s.memberships);
  const demands = useStore((s) => s.demands);
  const shared = useMode() === "live";
  const view = useTourView();
  const resultBox = useRef<HTMLDivElement>(null),
    form = useRef<HTMLFormElement>(null),
    asker = useRef<Element | null>(null);
  useEffect(() => {
    void preloadModel();
  }, []);

  const submit = async (d: { text: string; limit: number; qty: number; place: PlaceName }, reveal = true) => {
    const e: typeof errors = {};
    const unread = textProblem(d.text);
    if (unread) e.text = unread;
    if (!Number.isInteger(d.limit) || d.limit < 10) e.limit = "Enter whole rupees, ₹10 or more.";
    setErrors(e);
    if (e.text || e.limit) return;
    try {
      const saved = await api.postDemand(d);
      setDemand(saved);
      asker.current = reveal ? document.activeElement : null;
      await run(saved.text, saved.limit);
    } catch (x) {
      setErrors({ limit: (x as Error).message });
    }
  };
  const fill = (x: (typeof EXAMPLES)[number]) => {
    setText(x.text);
    setLimit(String(x.limit));
    setPlace(x.place);
    setQty("1");
    setErrors({});
    void submit({ ...x, qty: 1 });
  };

  // Take the reader to the answer, unless they have moved on to something else while it was worked out.
  useEffect(() => {
    if (phase.kind !== "done" || !asker.current) return;
    const stayed = [asker.current, document.body].includes(document.activeElement!);
    asker.current = null;
    if (!stayed) return;
    resultBox.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    if (innerWidth < 1024)
      resultBox.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
  }, [phase]);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  // The guided demo fills in the form and asks the real model.
  const script = view?.demand;
  useEffect(() => {
    if (!script) return;
    setText(script.text);
    setLimit(String(script.limit));
    setQty("1");
    setPlace(script.place);
    setErrors({});
    if (script.run) void submit({ ...script, qty: 1 }, false);
    else {
      setDemand(null);
      clear();
    }
  }, [script]); // eslint-disable-line react-hooks/exhaustive-deps

  const suggested = !limit && text ? extractAttributes(text).priceCeiling : null;
  const current = demand ? (demands.find((d) => d.id === demand.id) ?? demand) : null;
  return (
    <div className="sheet-w pb-16">
      <PageHead title="What do you want made?">
        Say it your own way: English, Hinglish, typos and all. You pay nothing now, and never more than the limit you
        set.
      </PageHead>
      <SeatNotice need="buyer" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 pb-12 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <form
          ref={form}
          data-tour="form"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void submit({ text, limit: Number(limit), qty: Number(qty), place });
          }}
          className="grid h-fit grid-cols-2 gap-4 lg:sticky lg:top-20"
          noValidate
        >
          <Textarea
            label="Your demand"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_TEXT}
            error={errors.text}
            placeholder="Navy hoodie with our college name, size L"
            className="col-span-2"
          />
          <Input
            label="Most you would pay, each"
            prefix="₹"
            value={limit}
            onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            error={errors.limit}
            hint={
              suggested ? (
                <button type="button" className="link" onClick={() => setLimit(String(suggested))}>
                  Use {formatINR(suggested)} from your text
                </button>
              ) : (
                "Fee included"
              )
            }
          />
          <Select label="Quantity" value={qty} onChange={(e) => setQty(e.target.value)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
          <Select
            label="Deliver to"
            value={place}
            onChange={(e) => setPlace(e.target.value as PlaceName)}
            className="col-span-2"
          >
            {PLACE_NAMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
          <Button type="submit" size="lg" disabled={phase.kind === "busy"} className="col-span-2">
            {phase.kind === "busy" ? (
              "Reading it"
            ) : (
              <>
                Find who else wants it
                <ArrowRight aria-hidden />
              </>
            )}
          </Button>
          <ModelStatus className="col-span-2" />
          {shared && (
            <p className="col-span-2 text-sm text-soft">
              In a shared session your demand is saved on our server. Nobody else in the session can read it, and it is
              deleted with the session.
            </p>
          )}
        </form>
        <div ref={resultBox} className="min-w-0">
          {phase.kind === "idle" && (
            <div>
              <h2 className="display-4">Or try one of these</h2>
              <ul className="mt-3 border-t border-edge">
                {EXAMPLES.map((x) => (
                  <li key={x.text}>
                    <button
                      type="button"
                      onClick={() => fill(x)}
                      className="group flex min-h-14 w-full items-center justify-between gap-4 border-b border-line py-3 text-left hover:bg-tint sm:px-3"
                    >
                      <span>{x.text}</span>
                      <ArrowRight className="size-4 shrink-0 text-soft group-hover:text-accent" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {phase.kind === "busy" && <Loading label={`Comparing “${phase.text}” with every open pool`} />}
          {phase.kind === "error" && (
            <Problem title="Matching stopped" onRetry={() => current && void run(current.text, current.limit)}>
              {phase.message}
            </Problem>
          )}
          {phase.kind === "done" && current && <Result demand={current} result={phase.result} onJoin={join} />}
        </div>
      </div>
      <Section
        title="Your pools"
        tour="mine"
        note={
          memberships.length ? "You pay only after a bid is accepted, and only if it is inside your limit." : undefined
        }
      >
        {memberships.length ? (
          <ul className={cn(memberships.length > 1 && "-mt-1")}>
            {memberships.map((m) => (
              <Mine key={m.poolId} m={m} onVerify={verify} />
            ))}
          </ul>
        ) : (
          <Empty title="You have not joined a pool yet">
            Write a demand above, or{" "}
            <Link to="/pools" className="link">
              look through the open pools
            </Link>
            .
          </Empty>
        )}
      </Section>
      {dialog}
    </div>
  );
}
