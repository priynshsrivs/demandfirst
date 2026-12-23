import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2, X } from "lucide-react";
import { attributeTokens } from "@/ai/attributes";
import { retryModel, useEngineStatus } from "@/ai/engine";
import { findPool, oneOf, whatIfs, type MatchResult, type WhatIf } from "@/ai/match";
import { WEIGHTS } from "@/ai/scoring";
import { difference } from "@/data/order-sheet";
import { store, useStore } from "@/data/store";
import { cn, formatINR } from "@/lib/utils";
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
        "grid text-sm text-soft *:col-start-1 *:row-start-1 before:invisible before:col-start-1 before:row-start-1 before:pl-6 before:content-[attr(data-hold)]",
        className,
      )}
    >
      <span className="flex items-start gap-2 [&>svg]:mt-0.5 [&>svg]:shrink-0">
        {s.phase === "ready" && (
          <>
            <Check className="size-4 text-good" aria-hidden />
            <span>{READY}</span>
          </>
        )}
        {s.phase === "idle" && <>The language model loads when you first need it. It is about 20 MB, once.</>}
        {s.phase === "loading" && (
          <>
            <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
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
            <X className="size-4 text-bad" aria-hidden />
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
    <p className={cn("max-w-[70ch] border-l-[3px] border-warn bg-tint px-4 py-3 text-[0.9375rem]", className)}>
      {said}
      {children && <> {children}</>}
    </p>
  ) : null;
}

const signed = (n: number) => `${n < 0 ? "-" : "+"}${Math.abs(n).toFixed(2)}`;

/** The arithmetic behind a match: three parts that add up to the score. */
export function ScoreSum({ result }: { result: MatchResult }) {
  const top = result.scores[0];
  if (!top) return null;
  return (
    <table className="sheet-table">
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
            <th scope="row" className="border-0! font-semibold!">
              Score
            </th>
            <td className="text-soft">needs {result.threshold.toFixed(2)} to match</td>
            <td className="r num text-2xl font-bold">{top.score.toFixed(2)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function PoolScores({ result }: { result: MatchResult }) {
  const pools = useStore((s) => s.pools);
  return (
    <ul className="space-y-2">
      {result.scores.map((s) => (
        <li key={s.poolId} className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 text-[0.9375rem]">
          <span className="truncate">{pools.find((p) => p.id === s.poolId)?.title}</span>
          <span className="num text-right text-lg">{s.score.toFixed(2)}</span>
          <span className="relative col-span-2 block h-2 bg-tint" aria-hidden>
            <i
              className={cn("absolute inset-0 origin-left", s.score >= result.threshold ? "bg-accent" : "bg-edge")}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, s.score))})` }}
            />
            <span
              className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-ink"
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
  if (result.method !== "model")
    return <p className="text-[0.9375rem] text-soft">Available once the language model is running.</p>;
  if (!list) return <div className="scan h-3" aria-hidden />;
  return (
    <ul className="space-y-3">
      {list.map((w) => (
        <li key={w.change} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 text-[0.9375rem]">
          {w.matched ? (
            <Check className="mt-1 size-4 text-good" aria-hidden />
          ) : (
            <X className="mt-1 size-4 text-soft" aria-hidden />
          )}
          <span>
            <span className="font-medium">If {w.change}:</span>{" "}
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
  if (!result.neighbours.length)
    return <p className="text-[0.9375rem] text-soft">Available once the language model is running.</p>;
  return (
    <ul>
      {result.neighbours.slice(0, n).map((x) => (
        <li
          key={x.i}
          className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-[0.9375rem] last:border-0"
        >
          <span>{texts?.[x.i] ?? "…"}</span>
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
    return (
      <p className="text-[0.9375rem] text-soft">No product, size or colour named. The match rests on meaning alone.</p>
    );
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1.5 text-[0.9375rem]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-1.5">
          <dt className="text-soft">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const formula = `${WEIGHTS.cos} × meaning + ${WEIGHTS.product.toFixed(2)} × same product (or minus for a different one) + ${WEIGHTS.attr} × shared details`;
