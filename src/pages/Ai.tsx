import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { textProblem } from "@/ai/attributes";
import { preloadModel } from "@/ai/engine";
import { onlyRefused } from "@/ai/match";
import { CLUSTER_THRESHOLD, MATCH_THRESHOLD, WEIGHTS } from "@/ai/scoring";
import evaluation from "@/data/evaluation.json";
import { useStore } from "@/data/store";
import { F1Chart, METHODS } from "@/parts/F1Chart";
import {
  AlsoNamed,
  Differs,
  ModelStatus,
  Nearest,
  PoolScores,
  ReadAs,
  ScoreSum,
  useMatcher,
  WhatIfs,
} from "@/parts/match";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Field";
import { ArrowRight, Bulb, Done, Info, Message, Ruler, Tag, type Icon } from "@/ui/icons";
import { Loading, PageHead, Problem, Section } from "@/ui/bits";

const TRY = [
  "warm hodie for 8 am labs, L, 750 tak",
  "something warm with a hood",
  "VIT t-shirt for the fest",
  "something to keep my chai hot till noon",
];
const STYLES = [
  ["plain", "Plain requests"],
  ["sizes", "Sizes and quantities"],
  ["typo", "Typos"],
  ["hinglish", "Hinglish"],
  ["indirect", "Vague wishes"],
  ["nearmiss", "Near misses"],
  ["noise", "Noise"],
] as const;
const POOL: Record<string, string> = {
  "vit-hoodie": "hoodie pool",
  "campus-bottles": "bottle pool",
  "bulk-notebooks": "notebook pool",
  "lab-keyboards": "keyboard pool",
};
const two = (n: number) => n.toFixed(2);

function Try() {
  const pools = useStore((s) => s.pools);
  const given = (useLocation().state as { text?: string } | null)?.text ?? "";
  const [text, setText] = useState(given);
  const [problem, setProblem] = useState<string | null>(null);
  const { phase, run, clear } = useMatcher();
  const ask = (t: string) => {
    const p = textProblem(t);
    setText(t);
    setProblem(p);
    if (p) clear();
    else void run(t.trim());
  };
  useEffect(() => {
    void preloadModel();
    if (given) ask(given);
  }, [given]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = phase.kind === "done" ? phase.result : null,
    to = pools.find((p) => p.id === r?.match?.poolId),
    refused = r && onlyRefused(r);
  return (
    <div data-tour="try">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          ask(text);
        }}
        className="flex max-w-3xl flex-col gap-3 sm:flex-row"
        noValidate
      >
        <Input
          label="Type any demand"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={160}
          placeholder="Misspell it, mix languages, be vague"
          error={problem}
          className="flex-1"
        />
        <Button type="submit" disabled={phase.kind === "busy"} className="sm:mt-[1.9rem] sm:self-start">
          See where it goes
          <ArrowRight />
        </Button>
      </form>
      <p className="mt-4 flex flex-wrap gap-2">
        {TRY.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => ask(t)}
            className="min-h-10 rounded-lg rounded-bl-[0.25rem] bg-tint px-3.5 py-2 text-left leading-snug transition-colors hover:bg-accent hover:text-on-accent"
          >
            {t}
          </button>
        ))}
      </p>
      <p className="mt-3 text-[0.9375rem] text-soft">
        A person would send the chai one to the bottles. Our matcher does not, and we left it in.
      </p>
      <ModelStatus className="mt-3" />
      {phase.kind === "busy" && <Loading label="Reading it" className="mt-7 max-w-md" />}
      {phase.kind === "error" && (
        <div className="mt-6">
          <Problem title="Matching stopped" onRetry={() => ask(text)}>
            {phase.message}
          </Problem>
        </div>
      )}
      {r && (
        <div className="cascade mt-8">
          <p role="status" className="display-2 max-w-[24ch]">
            {to ? (
              <>
                Goes to the{" "}
                <span className="rounded-lg bg-accent box-decoration-clone px-2 text-on-accent">{to.title}</span> pool.
              </>
            ) : refused ? (
              `Goes nowhere. You turned down ${refused}.`
            ) : (
              "Goes nowhere yet. No pool is close enough."
            )}
          </p>
          <AlsoNamed result={r} className="mt-3" />
          <p className="mt-3 text-[0.9375rem] text-soft">
            {r.method === "model"
              ? `Read by the language model in ${Math.max(1, Math.round(r.ms))} ms on this device.`
              : "Keyword matching only, because the model could not load."}
          </p>
          {to && <Differs text={r.text} poolId={to.id} className="mt-4" />}
          <div className="cascade mt-7 grid gap-x-12 gap-y-9 md:grid-cols-2">
            <div>
              <h3 className="display-4 mb-1">Why</h3>
              <ScoreSum result={r} />
            </div>
            <div>
              <h3 className="display-4 mb-3">What would change it</h3>
              <WhatIfs result={r} />
            </div>
            <div>
              <h3 className="display-4 mb-3">Score against every pool</h3>
              <PoolScores result={r} />
            </div>
            <div>
              <h3 className="display-4 mb-3">Closest messages</h3>
              <Nearest result={r} />
              <h3 className="display-4 mb-2 mt-6">What the rules read</h3>
              <ReadAs result={r} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Scores() {
  const groups = [
    ["Sent to the right pool", "routing", ["precision", "recall", "f1"]],
    ["Grouped from scratch, by pairs", "clustering", ["precision", "recall", "f1", "ari"]],
  ] as const;
  const names = { precision: "Precision", recall: "Recall", f1: "F1", ari: "ARI" };
  return (
    <div className="grid gap-x-14 gap-y-9 lg:grid-cols-2">
      {groups.map(([title, part, measures]) => (
        <table key={part} className="sheet-table snug h-fit">
          <caption className="pb-2 text-left font-semibold">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              {METHODS.map((m) => (
                <th key={m.id} scope="col" className="r w-[27%]">
                  {m.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {measures.map((k) => {
              const row = METHODS.map((m) => (evaluation.methods[m.id][part] as unknown as Record<string, number>)[k]),
                top = Math.max(...row);
              return (
                <tr key={k}>
                  <th scope="row">{names[k]}</th>
                  {row.map((v, i) => (
                    <td key={METHODS[i].id} className={cn("r num text-lg", v !== top && "text-soft")}>
                      <span
                        className={cn(
                          v === top && "-mr-2 inline-block rounded-md bg-accent px-2 py-0.5 font-bold text-on-accent",
                        )}
                      >
                        {two(v)}
                      </span>
                      {v === top && <span className="sr-only"> (best)</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}
    </div>
  );
}

export default function Ai() {
  const [lo, hi] = evaluation.hybridMinusKeyword;
  return (
    <div className="sheet-w pb-16">
      <PageHead title="Is the AI really needed? We measured it.">
        A keyword list is cheap and explains itself, so it is the bar to beat. Try to break the matcher first, then read
        the results, including the ones where keywords win.
      </PageHead>
      <Section title="Try it">
        <Try />
      </Section>
      <Section
        title="The result"
        tour="results"
        note={`${evaluation.total} synthetic messages, written and labelled for this test. ${evaluation.tune} set the weights. These scores are from the other ${evaluation.test}.`}
      >
        <div className="grid items-center gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <F1Chart />
          <p>
            Using meaning and product words together scores highest. Its lead over keywords alone, {two(lo)} to +
            {two(hi)} at 95% confidence, includes zero. On a set this small we cannot claim it always wins.
          </p>
        </div>
        <div className="mt-9">
          <Scores />
        </div>
        <p className="mt-4 max-w-[68ch] text-[0.9375rem] text-soft">
          Keywords have the best precision: they rarely send anyone to a wrong pool, but they miss people who never name
          the product. ARI is the adjusted Rand index, where 0 is chance and 1 is perfect.
        </p>
      </Section>
      <Section title="Where each one wins" note="Correct answers out of the messages of that kind.">
        <table className="sheet-table snug">
          <caption className="sr-only">Correct answers by kind of message</caption>
          <thead>
            <tr>
              <th scope="col">Kind of message</th>
              <th scope="col" className="r max-xs:hidden">
                Of
              </th>
              {METHODS.map((m) => (
                <th key={m.id} scope="col" className="r max-xs:w-[22%]">
                  {m.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STYLES.map(([k, name]) => {
              const s = METHODS.map((m) => evaluation.methods[m.id].byStyle[k]),
                best = Math.max(...s.map((x) => x.correct));
              return (
                <tr key={k}>
                  <td>
                    {name}
                    <span className="block text-sm text-soft xs:hidden">of {s[0].n}</span>
                  </td>
                  <td className="r num text-lg text-soft max-xs:hidden">{s[0].n}</td>
                  {s.map((x, i) => (
                    <td key={i} className={cn("r num text-lg", x.correct !== best && "text-soft")}>
                      <span
                        className={cn(
                          x.correct === best && "-mr-2 inline-block rounded-md bg-accent-tint px-2 py-0.5 font-bold",
                        )}
                      >
                        {x.correct}
                      </span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-4 max-w-[68ch] text-soft">
          Keywords win on near misses, and on typos, because we listed the common ones. Meaning wins on vague wishes
          such as “something warm with a hood”, where there is no keyword to find. That is the case for using both.
        </p>
      </Section>
      <Section
        title="Every mistake it made"
        note={`${evaluation.hybridErrors.length} of ${evaluation.test} held-out messages. We did not tune the system to fix these afterwards.`}
      >
        <table className="sheet-table max-sm:block">
          <caption className="sr-only">Messages the combined method got wrong</caption>
          <thead className="max-sm:sr-only">
            <tr>
              <th scope="col">Message</th>
              <th scope="col">Should go to</th>
              <th scope="col">Went to</th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {evaluation.hybridErrors.map((e) => (
              <tr
                key={e.text}
                className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-3 max-sm:last:border-0 max-sm:last:pb-0 max-sm:*:block max-sm:*:border-0! max-sm:*:py-0.5!"
              >
                <td>{e.text}</td>
                <td className="text-soft">
                  <span className="sm:hidden">Should go to: </span>
                  {e.expected ? POOL[e.expected] : "no pool"}
                </td>
                <td className="text-soft">
                  <span className="sm:hidden">Went to: </span>
                  {e.got ? POOL[e.got] : "no pool"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="How it decides">
        <ol className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          {(
            [
              [
                Message,
                "Meaning",
                `The model all-MiniLM-L6-v2 turns a message into 384 numbers. We compare them with the average of each pool. This is ${WEIGHTS.cos} of the score.`,
              ],
              [
                Tag,
                "Product",
                `A word list of products, with Hinglish names and common misspellings, checks what is being asked for. The same product adds ${WEIGHTS.product.toFixed(2)}. A different one takes ${WEIGHTS.product.toFixed(2)} away.`,
              ],
              [
                Ruler,
                "Details",
                `Shared sizes, colours and materials add up to ${WEIGHTS.attr}. The test showed they matter little.`,
              ],
              [
                Done,
                "Decision",
                `${two(MATCH_THRESHOLD)} or more joins the pool. Anything less can start a new one. To form pools from nothing, messages are merged while the groups score at least ${two(CLUSTER_THRESHOLD)}.`,
              ],
            ] satisfies [Icon, string, string][]
          ).map(([Picture, k, v]) => (
            <li key={k} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4">
              <span className="grid size-12 place-items-center rounded-full bg-tint text-[1.6rem]">
                <Picture />
              </span>
              <div>
                <h3 className="display-4">{k}</h3>
                <p className="mt-0.5 text-soft">{v}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="What this does not prove" bare>
        <ul className="max-w-3xl space-y-4">
          {[
            "The messages are synthetic, and made alongside the matcher. Real students will write things we did not think of.",
            "Four products is a small world. More products means more near misses.",
            "It has only been tested on English and Hinglish in Latin letters. It does not read Devanagari or Tamil script.",
            "Grouping people is not the same as proving they will pay. That is what confirmation, limits and paying only after a bid are for.",
          ].map((t) => (
            <li key={t} className="flex gap-3">
              <Info className="mt-0.5 shrink-0 text-[1.4rem]" />
              {t}
            </li>
          ))}
          <li className="flex gap-3">
            <Bulb className="mt-0.5 shrink-0 text-[1.4rem]" />
            <span>
              You can rerun every number:{" "}
              <code className="rounded-sm bg-tint px-1.5 py-0.5 text-[0.9375rem]">node scripts/evaluate.ts</code> in the{" "}
              <a className="link" href="https://github.com/priynshsrivs/demandfirst">
                repository
              </a>
              .
            </span>
          </li>
        </ul>
      </Section>
    </div>
  );
}
