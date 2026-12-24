import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { attributeTokens } from "@/ai/attributes";
import { retryModel, useEngineStatus } from "@/ai/engine";
import { findPool, oneOf, whatIfs, type MatchResult, type WhatIf } from "@/ai/match";
import { difference } from "@/data/order-sheet";
import { store, useStore } from "@/data/store";
import { secret } from "@/eggs/secrets";
import { wishFor } from "@/eggs/wish";
import { cn, formatINR } from "@/lib/utils";
import { Check, Info, Spinner, X } from "@/ui/icons";
import { corpusTexts, type Landing } from "./DemandMap";

const READY = "Language model ready. It runs on this device; your text is not sent anywhere for matching.";
/** Always says which matcher is running, and why if it is not the model. */
export function ModelStatus({ className }: { className?: string }) {
  const s = useEngineStatus();
  return (
    // The longest line holds its place from the start, so the page below does not move when the model is ready.
    <p
      role="status"
      data-hold={READY}
      className={cn(
        "grid text-[0.9375rem] leading-snug text-soft *:col-start-1 *:row-start-1 before:invisible before:col-start-1 before:row-start-1 before:pl-6 before:content-[attr(data-hold)]",
        className,
      )}
    >
      <span className="flex items-start gap-2 [&>svg]:mt-0.5 [&>svg]:shrink-0">
        {s.phase === "ready" && (
          <>
            <Check className="size-4 text-good" />
            <span>{READY}</span>
          </>
        )}
        {s.phase === "idle" && <>The language model loads when you first need it. It is about 20 MB, once.</>}
        {s.phase === "loading" && (
          <>
            <Spinner className="size-4 animate-spin text-ink" />
            {s.total > 1 && s.loaded >= s.total ? (
              <span>Starting the language model</span>
            ) : (
              <span>
                Loading the language model
                <span aria-hidden>
                  :{" "}
                  <span className="num text-base/none text-ink">
                    {Math.floor((100 * s.loaded) / Math.max(s.total, 1))}%
                  </span>
                </span>
              </span>
            )}
          </>
        )}
        {s.phase === "failed" && (
          <>
            <X className="size-4 text-bad" />
            <span>
              The model could not load ({s.reason}). Using keyword matching instead.{" "}
              <button type="button" onClick={retryModel} className="link">
                Try the model again
              </button>
            </span>
          </>
        )}
      </span>
    </p>
  );
}

export type MatchPhase =
  | { kind: "idle" }
  | { kind: "busy"; text: string }
  | { kind: "done"; result: MatchResult }
  | { kind: "error"; message: string };
/** Runs the matcher and drops answers that arrive after a newer question. */
export function useMatcher() {
  const [phase, setPhase] = useState<MatchPhase>({ kind: "idle" });
  const turn = useRef(0);
  const run = useCallback(async (text: string, limit?: number | null) => {
    const mine = ++turn.current;
    setPhase({ kind: "busy", text });
    try {
      const result = await findPool(text, store.get().pools, limit);
      if (mine !== turn.current) return null;
      setPhase({ kind: "done", result });
      const joke = wishFor(text);
      if (joke) secret("wish", joke);
      return result;
    } catch (e) {
      if (mine === turn.current) setPhase({ kind: "error", message: (e as Error).message });
      return null;
    }
  }, []);
  const clear = useCallback(() => {
    turn.current++;
    setPhase({ kind: "idle" });
  }, []);
  return { phase, run, clear };
}

/** One message is one product. Says so when a second one was left out. */
export function AlsoNamed({ result, className }: { result: MatchResult; className?: string }) {
  return result.attrs.also ? (
    <p className={cn("text-soft", className)}>
      You also named {oneOf(result.attrs.also)}. One message is one product, so send that one on its own.
    </p>
  ) : null;
}

/** Where the order is not what the message asked for. Shown before anyone joins. */
export function Differs({
  text,
  poolId,
  children,
  className,
}: {
  text: string;
  poolId: string;
  children?: ReactNode;
  className?: string;
}) {
  const said = difference(text, poolId);
  return said ? (
    <div className={cn("note max-w-[70ch]", className)}>
      <Info />
      <p>
        {said}
        {children && <> {children}</>}
      </p>
    </div>
  ) : null;
}

const signed = (n: number) => `${n < 0 ? "-" : "+"}${Math.abs(n).toFixed(2)}`;

/** The arithmetic behind a match: three parts that add up to the score. */
export function ScoreSum({ result }: { result: MatchResult }) {
  const top = result.scores[0];
  if (!top) return null;
  return (
    <table className="sheet-table adds-up">
      <caption className="sr-only">How the score was reached</caption>
      <tbody>
        {result.reasons.map((r) => (
          <tr key={r.label}>
            <th scope="row" className="w-24 font-semibold!">
              {r.label}
            </th>
            <td>{r.detail}</td>
            <td className="r num w-16 text-lg">{result.method === "model" ? signed(r.points) : ""}</td>
          </tr>
        ))}
        {result.method === "model" && (
          <tr>
            <th scope="row" className="font-semibold!">
              Score
            </th>
            <td className="text-soft">needs {result.threshold.toFixed(2)} to match</td>
            <td className="r">
              <span
                className={cn(
                  "total num inline-block rounded-md px-2.5 py-1.5 text-xl font-bold leading-none",
                  top.score >= result.threshold ? "bg-accent text-on-accent" : "bg-tint",
                )}
              >
                {top.score.toFixed(2)}
              </span>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function PoolScores({ result }: { result: MatchResult }) {
  const pools = useStore((s) => s.pools);
  return (
    <ul className="follow space-y-3">
      {result.scores.map((s) => (
        <li key={s.poolId} className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3">
          <span className="truncate">{pools.find((p) => p.id === s.poolId)?.title}</span>
          <span className="num text-right text-lg">{s.score.toFixed(2)}</span>
          <span className="relative col-span-2 mt-0.5 block h-3" aria-hidden>
            <span className="bar absolute inset-0 rounded-full bg-tint">
              <i
                className={cn("absolute inset-0 origin-left", s.score >= result.threshold ? "bg-strong" : "bg-edge")}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, s.score))})` }}
              />
            </span>
            <span
              className="absolute -inset-y-1 w-[3px] -translate-x-1/2 bg-accent dark:bg-ink"
              style={{ left: `${result.threshold * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Edits the text the way a sceptic would and shows what the matcher really does. */
export function WhatIfs({ result }: { result: MatchResult }) {
  const [list, setList] = useState<WhatIf[] | null>(null);
  useEffect(() => {
    let live = true;
    setList(null);
    whatIfs(result, store.get().pools)
      .then((w) => live && setList(w))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [result]);
  if (result.method !== "model") return <p className="text-soft">Available once the language model is running.</p>;
  if (!list) return <div className="scan h-3" aria-hidden />;
  return (
    <ul className="follow space-y-3">
      {list.map((w) => (
        <li key={w.change} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2.5 leading-snug">
          <span
            className={cn(
              "grid size-7 place-items-center rounded-full text-sm",
              w.matched ? "bg-good-tint text-good" : "bg-tint text-soft",
            )}
          >
            {w.matched ? <Check /> : <X />}
          </span>
          <span className="pt-0.5">
            <span className="font-semibold">If {w.change}:</span>{" "}
            <span className="text-soft">{w.outcome.charAt(0).toLowerCase() + w.outcome.slice(1)}.</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const CLOSEST = 4;
/** Where an answer goes on the map, with lines to the same messages that Nearest lists. */
export const landingOf = (r: MatchResult, key: string, n = CLOSEST): Landing => ({
  key,
  at: r.at,
  neighbours: r.neighbours.slice(0, n).map((x) => x.i),
  poolId: r.match?.poolId ?? null,
});

export function Nearest({ result, n = CLOSEST }: { result: MatchResult; n?: number }) {
  const [texts, setTexts] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    void corpusTexts().then((t) => live && setTexts(t));
    return () => {
      live = false;
    };
  }, []);
  if (!result.neighbours.length) return <p className="text-soft">Available once the language model is running.</p>;
  return (
    <ul className="follow space-y-2">
      {result.neighbours.slice(0, n).map((x) => (
        <li key={x.i} className="flex items-center justify-between gap-3">
          <span className="rounded-lg rounded-bl-[0.25rem] bg-tint px-3.5 py-2 leading-snug">
            {texts?.[x.i] ?? "…"}
          </span>
          <span className="num text-base text-soft">{x.sim.toFixed(2)}</span>
        </li>
      ))}
    </ul>
  );
}

const NAME: Record<string, string> = {
  product: "Product",
  size: "Size",
  colour: "Colour",
  material: "Material",
  detail: "Detail",
  campus: "Campus",
};
/** What the rules read out of the sentence. */
export function ReadAs({ result }: { result: MatchResult }) {
  const by = new Map<string, string[]>();
  for (const t of attributeTokens(result.attrs)) {
    const [k, v] = t.split(":");
    by.set(k, [...(by.get(k) ?? []), v]);
  }
  const rows: [string, ReactNode][] = [...by].map(([k, v]) => [NAME[k] ?? k, v.join(", ")]);
  if (result.attrs.refused.length) rows.push(["Turned down", result.attrs.refused.join(", ")]);
  if (result.attrs.priceCeiling)
    rows.push([
      "Limit",
      <span key="l" className="num text-base">
        {formatINR(result.attrs.priceCeiling)}
      </span>,
    ]);
  if (!rows.length)
    return <p className="text-soft">No product, size or colour named. The match rests on meaning alone.</p>;
  return (
    <dl className="flex flex-wrap gap-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-1.5 rounded-full bg-tint px-3.5 py-1.5 leading-snug">
          <dt className="text-soft">{k}</dt>
          <dd className="font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
