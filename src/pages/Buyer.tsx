import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { extractAttributes, textProblem } from "@/ai/attributes";
import { preloadModel } from "@/ai/engine";
import { onlyRefused, type MatchResult } from "@/ai/match";
import { orderSizes, sizesOf, withSize } from "@/data/order-sheet";
import { PLACE_NAMES, type PlaceName } from "@/data/places";
import { allIn, isOpen, unitsOf } from "@/data/pricing";
import { FLAG_TEXT } from "@/data/risk";
import { dues, MAX_TEXT, rankedOf } from "@/data/rules";
import { api, useMode, useStore } from "@/data/store";
import type { PoolIcon } from "@/data/catalog";
import type { Demand, Membership, Pool } from "@/data/types";
import { useTourView } from "@/demo/context";
import { DemandMap } from "@/parts/DemandMap";
import { PayDialog, ReceiptView, SizeSelect, useJoin } from "@/parts/flows";
import { PriceChip } from "@/parts/pool-bits";
import { SeatNotice } from "@/parts/live";
import { AlsoNamed, Differs, landingOf, ModelStatus, Nearest, ScoreSum, useMatcher, WhatIfs } from "@/parts/match";
import { whenSeen } from "@/lib/motion";
import { formatINR, formatNum } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Input, Select, Textarea } from "@/ui/Field";
import { ArrowRight, Bag, Coins, Done, Lower, People, X, type Icon } from "@/ui/icons";
import { Product } from "@/ui/Product";
import { Empty, Loading, PageHead, Problem, Section, Tape } from "@/ui/bits";
import { toast } from "@/ui/toast";

const EXAMPLES: { text: string; limit: number; place: PlaceName; icon: PoolIcon }[] = [
  {
    text: "Navy VIT hoodie with embroidered logo, size L, under ₹800",
    limit: 800,
    place: "VIT Vellore",
    icon: "hoodie",
  },
  { text: "garam pullover chahiye college ke naam ke saath, XL", limit: 750, place: "VIT Bhopal", icon: "hoodie" },
  {
    text: "Steel water bottle that keeps drinks cold, with our campus logo",
    limit: 420,
    place: "VIT Chennai",
    icon: "bottle",
  },
  { text: "Foldable study lamp with USB charging for hostel rooms", limit: 900, place: "VIT Vellore", icon: "package" },
];
const NEXT: [Icon, string, string][] = [
  [People, "We find the others", "The model looks for everyone who asked for the same thing, however they said it."],
  [Lower, "Factories bid the price down", "They see how many of you there are and compete for the order."],
  [Coins, "You pay last", "Only once a price is accepted, and only if it is inside your limit."],
];

/** What the buyer would pay right now, and whether their limit covers it. */
function PriceLine({ pool, limit }: { pool: Pool; limit: number }) {
  const best = useStore((s) => rankedOf(s, pool.id)[0]);
  if (!best) return <p className="text-soft">No bids yet. You would hear the price before paying anything.</p>;
  const pays = allIn(best.quote.price);
  return (
    <p>
      At the best bid so far you would pay{" "}
      <span className="whitespace-nowrap">
        <PriceChip price={pays} className="mx-0.5" />.
      </span>{" "}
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
    <div className="cascade" data-tour="match">
      {result.match && pool ? (
        <div ref={card} className="panel p-5 sm:p-7">
          <div className="grid gap-x-6 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
            <Product
              icon={pool.icon}
              eager
              sizes="(min-width: 640px) 12rem, 90vw"
              className="mb-4 w-full max-sm:aspect-[2/1] sm:order-last sm:mb-0"
            />
            <div>
              <p className="chip pops bg-good-tint text-good [--duo:transparent]">
                <Done />
                <span>
                  Match, score <span className="num">{result.match.score.toFixed(2)}</span>
                </span>
              </p>
              <h2 tabIndex={-1} className="display-2 mt-3 outline-offset-4">
                {formatNum(pool.buyers)} people want this too.
              </h2>
              <p className="mt-2 text-soft">
                <Link to={`/pools/${pool.id}`} className="link">
                  {pool.title}
                </Link>
                , target {formatNum(pool.target)} {pool.units}
              </p>
            </div>
          </div>
          <Tape value={unitsOf(pool)} target={pool.target} unit={pool.units} className="mb-5 mt-5" />
          <PriceLine pool={pool} limit={demand.limit} />
          <AlsoNamed result={result} className="mt-2" />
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
              <p className="mr-1 flex items-center gap-2 font-semibold">
                <Done className="text-2xl text-good [--duo:var(--good-tint)]" />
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
        <div className="panel p-5 sm:p-7">
          <p className="chip bg-tint">
            <X className="text-[0.9em]" />
            No match
          </p>
          <h2 tabIndex={-1} className="display-2 mt-3 outline-offset-4">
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
              <p className="mt-3 text-[0.9375rem] text-soft">
                Your first few words become the pool’s public title. Do not put personal details in them.
              </p>
            </>
          )}
        </div>
      )}
      <div ref={whenSeen} className="part panel mt-4 grid gap-x-10 gap-y-8 p-5 sm:p-7 xl:grid-cols-2">
        <div>
          <h3 className="display-4 mb-1">Why</h3>
          <ScoreSum result={result} />
        </div>
        <div>
          <h3 className="display-4 mb-3">What would change the answer</h3>
          <WhatIfs result={result} />
        </div>
        <div>
          <h3 className="display-4 mb-3">Closest messages</h3>
          <Nearest result={result} n={3} />
        </div>
        <div>
          <h3 className="display-4 mb-3">Where yours landed</h3>
          <DemandMap landing={landingOf(result, demand.id, 3)} />
        </div>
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
    <li className="panel grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 p-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-6 sm:p-5">
      <Product icon={pool.icon} sizes="9rem" className="w-full sm:row-span-2" />
      <div className="self-center sm:self-end">
        <h3 className="display-3">
          <Link to={`/pools/${pool.id}`} className="hover:underline">
            {pool.title}
          </Link>
        </h3>
        <p className="mt-1 text-soft">
          {m.qty} {m.qty > 1 ? pool.units : pool.unit}
          {sizes.length > 0 && `, size ${sizes.join(" and ")},`} to {m.place}, at most {formatINR(m.limit)} each
        </p>
      </div>
      <div className="mt-4 max-sm:col-span-2 sm:col-start-2">
        {d.state === "paid" && m.paid ? (
          <ReceiptView receipt={m.paid} deposit={via === "deposit"} />
        ) : d.state === "due" ? (
          <>
            <p className="mb-3">
              Accepted at {formatINR(d.unitPrice!)}. You pay{" "}
              <span className="whitespace-nowrap">
                <PriceChip price={d.total!} className="mx-0.5" />,
              </span>{" "}
              fee included.
            </p>
            <Button onClick={() => setPaying(true)}>Review and pay</Button>
          </>
        ) : d.state === "released" ? (
          <p>The accepted price is above your limit. You are released and owe nothing.</p>
        ) : d.state === "not-counted" ? (
          <p>This sign-up was never confirmed, so it is not part of the order. You owe nothing.</p>
        ) : m.standing === "verified" ? (
          <p className="flex items-start gap-2 font-medium">
            <Done className="shrink-0 text-2xl text-good [--duo:var(--good-tint)]" />
            <span>
              Counted.{" "}
              {isOpen(pool)
                ? "Waiting for a bid to be accepted."
                : "This pool has closed without an order, so you owe nothing."}
            </span>
          </p>
        ) : m.standing === "unverified" ? (
          <>
            <p className="mb-3 font-medium text-warn">Listed, but not counted yet.</p>
            <Button size="sm" onClick={onVerify}>
              Confirm it is you
            </Button>
          </>
        ) : (
          <p className="font-medium text-warn">Listed, not counted: {FLAG_TEXT[m.standing].toLowerCase()}.</p>
        )}
      </div>
      {paying && <PayDialog pool={pool} m={m} onClose={() => setPaying(false)} />}
    </li>
  );
}

export default function Buyer() {
  // What was typed on the start page. It travels in memory, never in the address.
  const given = (useLocation().state as { text?: string } | null)?.text ?? "";
  const [text, setText] = useState(given),
    [limit, setLimit] = useState(""),
    [qty, setQty] = useState("1"),
    [place, setPlace] = useState<PlaceName>("VIT Vellore");
  const [errors, setErrors] = useState<{ text?: string; limit?: string }>({});
  const limitBox = useRef<HTMLDivElement>(null);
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
    if (given) limitBox.current?.querySelector("input")?.focus(); // the sentence is written, so the price is next
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    void submit({ text: x.text, limit: x.limit, place: x.place, qty: 1 });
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
      <div
        ref={whenSeen}
        className="part grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]"
      >
        <form
          ref={form}
          data-tour="form"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void submit({ text, limit: Number(limit), qty: Number(qty), place });
          }}
          className="panel grid h-fit grid-cols-[minmax(0,1fr)_5.5rem] gap-x-4 gap-y-5 p-5 sm:p-7 lg:sticky lg:top-22"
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
          <div ref={limitBox}>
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
          </div>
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
                <ArrowRight />
              </>
            )}
          </Button>
          <ModelStatus className="col-span-2" />
          {shared && (
            <p className="col-span-2 text-[0.9375rem] text-soft">
              In a shared session your demand is saved on our server. Nobody else in the session can read it, and it is
              deleted with the session.
            </p>
          )}
        </form>
        <div ref={resultBox} className="cascade min-w-0">
          {phase.kind === "idle" && (
            <>
              <h2 className="display-3">Or try one of these</h2>
              <ul className="cascade mt-3 grid gap-3 sm:grid-cols-2">
                {EXAMPLES.map((x) => (
                  <li key={x.text}>
                    <button
                      type="button"
                      onClick={() => fill(x)}
                      className="panel group grid h-full w-full grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4 p-3 pr-4 text-left transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <Product icon={x.icon} sizes="6rem" className="w-full rounded-md" />
                      <span className="leading-snug decoration-accent decoration-2 underline-offset-4 group-hover:underline">
                        {x.text}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <h2 className="display-3 mt-9">What happens next</h2>
              <ol className="cascade mt-4 space-y-5">
                {NEXT.map(([Picture, k, v]) => (
                  <li key={k} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4">
                    <span className="grid size-12 place-items-center rounded-full bg-tint text-[1.6rem]">
                      <Picture />
                    </span>
                    <p>
                      <span className="block font-semibold">{k}</span>
                      <span className="text-soft">{v}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
          {phase.kind === "busy" && (
            <div className="panel p-5 sm:p-7">
              <Loading label={`Comparing “${phase.text}” with every open pool`} />
            </div>
          )}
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
        bare
        note={
          memberships.length ? "You pay only after a bid is accepted, and only if it is inside your limit." : undefined
        }
      >
        {memberships.length ? (
          <ul className="cascade space-y-4">
            {memberships.map((m) => (
              <Mine key={m.poolId} m={m} onVerify={verify} />
            ))}
          </ul>
        ) : (
          <div className="panel">
            <Empty icon={Bag} title="You have not joined a pool yet">
              Write a demand above, or{" "}
              <Link to="/pools" className="link">
                look through the open pools
              </Link>
              .
            </Empty>
          </div>
        )}
      </Section>
      {dialog}
    </div>
  );
}
