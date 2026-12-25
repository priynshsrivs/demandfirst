import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { runLab, preloadModel, type LabResult } from "@/ai/engine";
import { CLUSTER_THRESHOLD } from "@/ai/scoring";
import { allIn, feeOn, isOpen, orderValue, paise, unitsAt, unitsOf } from "@/data/pricing";
import { winningQuote } from "@/data/ranking";
import { rankedOf } from "@/data/rules";
import { api, useSeat, useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { corpusTexts } from "@/parts/DemandMap";
import { SeatNotice } from "@/parts/live";
import { ModelStatus } from "@/parts/match";
import { resetDemo } from "@/parts/Shell";
import { whenSeen } from "@/lib/motion";
import { useNow } from "@/lib/useNow";
import { formatINR, formatNum, timeAgo } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Coins, Done, Factory, People, Phone, Reset, Spinner, type Icon } from "@/ui/icons";
import { PageHead, Problem, Section, Tally } from "@/ui/bits";
import { cheer } from "@/ui/threads";
import { toast } from "@/ui/toast";

function AwardDialog({ pool, onClose }: { pool: Pool; onClose: () => void }) {
  const ranked = useStore((s) => rankedOf(s, pool.id));
  const win = useStore((s) =>
    winningQuote(
      pool,
      s.quotes.filter((q) => q.poolId === pool.id),
      s.makers,
    ),
  )!;
  const [busy, setBusy] = useState(false);
  const units = unitsAt(pool, win.quote.price);
  const accept = async () => {
    setBusy(true);
    try {
      await api.award(pool.id);
      toast.success(
        `Accepted at ${formatINR(win.quote.price)}`,
        `${win.maker.name} makes ${formatNum(units)} ${pool.units}.`,
      );
      cheer();
    } catch (e) {
      toast.error("Could not accept", (e as Error).message);
    }
    onClose();
  };
  return (
    <Dialog title={`Accept ${formatINR(win.quote.price)} from ${win.maker.name}?`} intro={pool.title} onClose={onClose}>
      <table className="sheet-table">
        <caption className="sr-only">Every bid, and whether it keeps enough buyers</caption>
        <thead>
          <tr>
            <th scope="col">Bid</th>
            <th scope="col" className="r">
              Buyers stay
            </th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((r) => {
            const kept = unitsAt(pool, r.quote.price),
              it = r.quote.id === win.quote.id;
            return (
              <tr key={r.quote.id} className={it ? "font-medium" : ""}>
                <td>
                  <span className="num text-lg">{formatINR(r.quote.price)}</span>{" "}
                  <span className="block text-[0.9375rem] font-normal leading-snug text-soft">{r.maker.name}</span>
                </td>
                <td className="r num text-lg">{formatNum(kept)}</td>
                <td>
                  {it ? (
                    <span className="chip bg-good-tint text-good [--duo:transparent]">
                      <Done />
                      Wins
                    </span>
                  ) : kept < pool.target ? (
                    <span className="text-soft">Too few, needs {formatNum(pool.target)}</span>
                  ) : (
                    <span className="text-soft">Ranked #{r.rank}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-4 text-soft">
        {formatNum(units)} buyers will each owe {formatINR(allIn(win.quote.price))}. Our fee is{" "}
        {formatINR(paise(feeOn(win.quote.price) * units))}. This closes the pool and cannot be undone, except by
        resetting the demo.
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Button size="lg" disabled={busy} onClick={() => void accept()}>
          Accept {formatINR(win.quote.price)}
        </Button>
        <Button size="lg" kind="quiet" onClick={onClose}>
          Not yet
        </Button>
      </div>
    </Dialog>
  );
}

function Decision({ pool, onAccept }: { pool: Pool; onAccept: () => void }) {
  const { admin } = useSeat();
  const win = useStore((s) =>
    winningQuote(
      pool,
      s.quotes.filter((q) => q.poolId === pool.id),
      s.makers,
    ),
  );
  const bids = useStore((s) => s.quotes.filter((q) => q.poolId === pool.id).length);
  const maker = useStore((s) =>
    pool.award
      ? s.makers.find((m) => m.id === s.quotes.find((q) => q.id === pool.award!.quoteId)?.makerId)?.name
      : null,
  );
  const units = unitsOf(pool);
  return (
    <tr className="max-sm:grid max-sm:grid-cols-2 max-sm:border-b max-sm:border-line max-sm:py-4 max-sm:last:border-0 max-sm:last:pb-0 max-sm:*:border-0! max-sm:*:px-0! max-sm:*:py-0.5!">
      <td className="max-sm:col-span-2">
        <Link to={`/pools/${pool.id}`} className="font-semibold hover:underline">
          {pool.title}
        </Link>
        <span className="block text-[0.9375rem] text-soft">
          {bids} {bids === 1 ? "bid" : "bids"}
        </span>
      </td>
      <td className="r max-sm:text-left!">
        <span className="num text-lg">{formatNum(units)}</span>
        <span className="block text-[0.9375rem] text-soft">of {formatNum(pool.target)}</span>
      </td>
      <td className="r">
        <span className="num text-lg">
          {pool.award ? formatINR(pool.award.price) : win ? formatINR(win.quote.price) : "None"}
        </span>
        <span className="block text-[0.9375rem] text-soft">{pool.award ? maker : win ? win.maker.name : ""}</span>
      </td>
      <td className="r sm:w-56 max-sm:col-span-2 max-sm:pt-3! max-sm:text-left!">
        {pool.award ? (
          <span className="chip bg-good-tint text-good [--duo:transparent]">
            <Done />
            Accepted
          </span>
        ) : !isOpen(pool) ? (
          <span className="text-[0.9375rem] text-soft">Closed without an order</span>
        ) : units < pool.target ? (
          <span className="text-[0.9375rem] text-soft">
            {formatNum(pool.target - units)} more verified buyers needed
          </span>
        ) : win && !admin ? (
          <span className="text-[0.9375rem] text-soft">Waiting for the host</span>
        ) : win ? (
          <Button size="sm" onClick={onAccept} aria-label={`Accept ${formatINR(win.quote.price)} for ${pool.title}`}>
            Accept {formatINR(win.quote.price)}
          </Button>
        ) : (
          <span className="text-[0.9375rem] text-soft">No bid keeps {formatNum(pool.target)} buyers yet</span>
        )}
      </td>
    </tr>
  );
}

function Lab() {
  const [threshold, setThreshold] = useState(CLUSTER_THRESHOLD);
  const [state, setState] = useState<{ busy?: boolean; result?: LabResult; texts?: string[]; error?: string }>({});
  const run = async () => {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try {
      if (!(await preloadModel()))
        throw new Error("The language model could not load, so there is nothing to group with.");
      const [result, texts] = await Promise.all([runLab(threshold), corpusTexts()]);
      setState({ result, texts });
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  };
  const r = state.result,
    big = r?.clusters.filter((c) => c.ids.length > 4) ?? [];
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <label className="block w-full max-w-xs font-semibold">
          Threshold <span className="num text-lg">{threshold.toFixed(2)}</span>
          <input
            type="range"
            min={0.05}
            max={0.45}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="mt-1 block h-8 w-full"
          />
        </label>
        <Button onClick={() => void run()} disabled={state.busy}>
          {state.busy ? (
            <>
              <Spinner className="animate-spin" />
              Grouping
            </>
          ) : (
            "Group all 1,735 messages"
          )}
        </Button>
      </div>
      <p className="mt-2 max-w-[60ch] text-[0.9375rem] text-soft">
        Lower merges more. Higher splits more. {CLUSTER_THRESHOLD.toFixed(2)} was chosen on the tuning half of the test
        set.
      </p>
      {state.error && (
        <div className="mt-5">
          <Problem title="Could not group the messages" onRetry={() => void run()}>
            {state.error}
          </Problem>
        </div>
      )}
      {r && (
        <div className="enter mt-6">
          <p role="status">
            {formatNum(r.total)} messages became <strong>{formatNum(r.clusters.length)} groups</strong> in{" "}
            {formatNum(Math.round(r.ms))} ms on this device, at {r.threshold.toFixed(2)}.
          </p>
          <table className="sheet-table mt-3">
            <caption className="sr-only">Groups found, largest first</caption>
            <thead>
              <tr>
                <th scope="col" className="r w-20">
                  Messages
                </th>
                <th scope="col" className="w-32 pl-4! max-xs:hidden">
                  Product read
                </th>
                <th scope="col" className="max-xs:pl-4!">
                  An example from the group
                </th>
              </tr>
            </thead>
            <tbody>
              {big.slice(0, 10).map((c) => (
                <tr key={c.ids[0]}>
                  <td className="r num text-lg">{formatNum(c.ids.length)}</td>
                  <td className="pl-4! max-xs:hidden">{c.product ?? "mixed"}</td>
                  <td className="text-soft max-xs:pl-4!">
                    <span className="block text-ink xs:hidden">{c.product ?? "mixed"}</span>
                    {state.texts?.[c.example]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.clusters.length > Math.min(10, big.length) && (
            <p className="mt-2 text-[0.9375rem] text-soft">
              And {formatNum(r.clusters.length - Math.min(10, big.length))} smaller groups.
            </p>
          )}
        </div>
      )}
      <ModelStatus className="mt-5" />
    </div>
  );
}

/** The four totals, on one sheet. */
function Total({ icon: Picture, value, children }: { icon: Icon; value: string; children: ReactNode }) {
  return (
    <div className="relative flex flex-col-reverse justify-end gap-y-0.5 pt-[3.25rem] sm:pl-[3.6rem] sm:pt-0">
      <dt className="text-[0.9375rem] leading-snug text-soft">
        <span className="absolute left-0 top-0 grid size-11 place-items-center rounded-full bg-tint text-[1.5rem] text-ink">
          <Picture />
        </span>
        {children}
      </dt>
      <dd className="text-[clamp(1.15rem,5.9vw,1.6rem)] font-bold leading-tight">
        <Tally>{value}</Tally>
      </dd>
    </div>
  );
}

export default function Admin() {
  const pools = useStore((s) => s.pools);
  const activity = useStore((s) => s.activity.slice(0, 8));
  const now = useNow(30_000);
  const [awarding, setAwarding] = useState<string | null>(null);
  const { admin } = useSeat();
  const live = pools.filter((p) => p.status !== "delivered"),
    done = live.filter((p) => p.award);
  const open = live.filter((p) => isOpen(p));
  const sum = (f: (p: Pool) => number, of = live) => of.reduce((t, p) => t + f(p), 0);
  const pool = pools.find((p) => p.id === awarding && !p.award);
  return (
    <div className="sheet-w pb-16">
      <PageHead
        title="Run the platform"
        actions={
          <>
            <ButtonLink to="/pitch" kind="line">
              See the business case
            </ButtonLink>
            {admin && (
              <Button kind="line" onClick={() => void resetDemo()}>
                <Reset />
                Reset demo
              </Button>
            )}
          </>
        }
      >
        Accept bids, see what is not counted and why, and regroup every message with the model.
      </PageHead>
      <SeatNotice need="admin" />
      <dl ref={whenSeen} className="part panel grid grid-cols-2 gap-x-5 gap-y-7 p-5 sm:p-7 xl:grid-cols-4">
        <Total icon={People} value={formatNum(sum(unitsOf, open))}>
          verified units in {open.length} open pools
        </Total>
        <Total icon={Phone} value={formatNum(sum((p) => p.excluded.unverified + p.excluded.flagged))}>
          sign-ups listed but not counted
        </Total>
        <Total icon={Factory} value={formatINR(sum((p) => orderValue(p.award!, p.award!.units), done))}>
          accepted orders, paid to manufacturers
        </Total>
        <Total icon={Coins} value={formatINR(paise(sum((p) => feeOn(p.award!.price) * p.award!.units, done)))}>
          our 5% fee on those orders
        </Total>
      </dl>
      <Section
        title="Accept a bid"
        tour="award"
        note="The rule picks the bid: best rank among those that keep at least the target number of buyers. A person confirms it."
      >
        <table className="sheet-table max-sm:block">
          <caption className="sr-only">Pools and the bid that would win</caption>
          <thead className="max-sm:sr-only">
            <tr>
              <th scope="col">Pool</th>
              <th scope="col" className="r">
                Verified
              </th>
              <th scope="col" className="r">
                Winning bid
              </th>
              <th scope="col" className="r">
                Decision
              </th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {live.map((p) => (
              <Decision key={p.id} pool={p} onAccept={() => setAwarding(p.id)} />
            ))}
          </tbody>
        </table>
      </Section>
      <Section
        title="Not counted"
        note="These sign-ups count towards no target, bid, campus total or fee. Both rules are simple and can be fooled; the limits are written up in the repository."
      >
        <table className="sheet-table">
          <caption className="sr-only">Sign-ups left out, by pool</caption>
          <thead>
            <tr>
              <th scope="col">Pool</th>
              <th scope="col" className="r">
                Phone not confirmed
              </th>
              <th scope="col" className="r">
                Flagged
              </th>
            </tr>
          </thead>
          <tbody>
            {live.map((p) => (
              <tr key={p.id}>
                <td>{p.title}</td>
                <td className="r num text-lg">{p.excluded.unverified}</td>
                <td className="r num text-lg">{p.excluded.flagged}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 max-w-[62ch] text-[0.9375rem] text-soft">
          Flagged means the same phone signed up twice, or the price limit was below half of the guide price.
        </p>
      </Section>
      <Section
        title="Regroup the messages"
        tour="lab"
        note="Forget the pools and start again from raw text. The groups should come out the same."
      >
        <Lab />
      </Section>
      <Section title="Activity">
        <ul className="divide-y divide-line">
          {activity.map((a) => (
            <li key={a.id} className="flex items-baseline justify-between gap-6 py-3 leading-snug first:pt-0 last:pb-0">
              <span>{a.text}</span>
              <span className="shrink-0 text-[0.9375rem] text-soft">{timeAgo(a.at, now)}</span>
            </li>
          ))}
        </ul>
      </Section>
      {pool && <AwardDialog pool={pool} onClose={() => setAwarding(null)} />}
    </div>
  );
}
