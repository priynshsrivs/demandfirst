import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { ArrowRight, Check, Minus } from "lucide-react";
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
        <Button type="submit" disabled={phase.kind === "busy"} className="sm:mt-[1.625rem] sm:self-start">
          See where it goes
          <ArrowRight aria-hidden />
        </Button>
      </form>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
        {TRY.map((t) => (
          <button key={t} type="button" onClick={() => ask(t)} className="link min-h-8 text-left">
            {t}
          </button>
        ))}
      </p>
      <p className="mt-2 text-sm text-soft">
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
        <div className="enter mt-8">
          <p role="status" className="display-2 max-w-[24ch] text-[clamp(1.8rem,1.4rem+1.8vw,2.8rem)]">
            {to ? (
              <>
                Goes to the <span className="text-accent">{to.title}</span> pool.
              </>
            ) : refused ? (
              `Goes nowhere. You turned down ${refused}.`
            ) : (
              "Goes nowhere yet. No pool is close enough."
            )}
          </p>
          <AlsoNamed result={r} className="mt-3" />
          <p className="mt-2 text-sm text-soft">
            {r.method === "model"
              ? `Read by the language model in ${Math.max(1, Math.round(r.ms))} ms on this device.`
              : "Keyword matching only, because the model could not load."}
          </p>
          {to && <Differs text={r.text} poolId={to.id} className="mt-4" />}
          <div className="mt-7 grid gap-x-12 gap-y-9 md:grid-cols-2">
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
              <h3 className="display-4 mb-1">Closest messages</h3>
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
  const cols = [
    ["Precision", "routing", "precision"],
    ["Recall", "routing", "recall"],
    ["F1", "routing", "f1"],
    ["Precision", "clustering", "precision"],
    ["Recall", "clustering", "recall"],
    ["F1", "clustering", "f1"],
    ["ARI", "clustering", "ari"],
  ] as const;
  const get = (m: (typeof METHODS)[number]["id"], c: (typeof cols)[number]) =>
    (evaluation.methods[m][c[1]] as unknown as Record<string, number>)[c[2]];
  return (
    <div
      className="relative -mx-1 overflow-x-auto px-1"
      tabIndex={0}
      role="region"
      aria-label="Scores by method, scrolls sideways on small screens"
    >
      <table className="sheet-table min-w-[44rem]">
        <caption className="sr-only">Precision, recall and F1 for the three methods on held-out demands</caption>
        <thead>
          <tr>
            <td className="border-0! pb-0!" />
            <th scope="colgroup" colSpan={3} className="border-0! pb-0!">
              Sent to the right pool
            </th>
            <th scope="colgroup" colSpan={4} className="border-0! pb-0!">
              Grouped from scratch, by pairs
            </th>
          </tr>
          <tr>
            <th scope="col">Method</th>
            {cols.map((c, i) => (
              <th key={i} scope="col">
                {c[0]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {METHODS.map((m) => (
            <tr key={m.id}>
              <th scope="row" className="font-medium!">
                {m.name}
              </th>
              {cols.map((c, i) => {
                const v = get(m.id, c),
                  top = v === Math.max(...METHODS.map((x) => get(x.id, c)));
                return (
                  <td key={i} className={cn("num text-xl", top ? "font-extrabold text-accent" : "text-soft")}>
                    {two(v)}
                    {top && <span className="sr-only"> (best)</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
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
        <F1Chart className="max-w-3xl" />
        <p className="mt-4 max-w-[68ch]">
          Using meaning and product words together scores highest. Its lead over keywords alone, {two(lo)} to +{two(hi)}{" "}
          at 95% confidence, includes zero. On a set this small we cannot claim it always wins.
        </p>
        <div className="mt-9">
          <Scores />
        </div>
        <p className="mt-3 max-w-[68ch] text-sm text-soft">
          Keywords have the best precision: they rarely send anyone to a wrong pool, but they miss people who never name
          the product. ARI is the adjusted Rand index, where 0 is chance and 1 is perfect.
        </p>
      </Section>
      <Section title="Where each one wins" note="Correct answers out of the messages of that kind.">
        <table className="sheet-table max-w-3xl">
          <caption className="sr-only">Correct answers by kind of message</caption>
          <thead>
            <tr>
              <th scope="col">Kind of message</th>
              <th scope="col" className="r">
                Of
              </th>
              {METHODS.map((m) => (
                <th key={m.id} scope="col" className="r">
                  {m.id === "hybrid" ? "Both" : m.name}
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
                  <td>{name}</td>
                  <td className="r num text-lg text-soft">{s[0].n}</td>
                  {s.map((x, i) => (
                    <td
                      key={i}
                      className={cn("r num text-lg", x.correct === best ? "font-extrabold text-ink" : "text-soft")}
                    >
                      {x.correct}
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
        <table className="sheet-table max-w-4xl max-sm:block">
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
                className="max-sm:block max-sm:border-b max-sm:border-line max-sm:py-3 max-sm:*:block max-sm:*:border-0! max-sm:*:py-0.5!"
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
        <ol className="max-w-3xl">
          {[
            [
              "Meaning",
              `The model all-MiniLM-L6-v2 turns a message into 384 numbers. We compare them with the average of each pool. This is ${WEIGHTS.cos} of the score.`,
            ],
            [
              "Product",
              `A word list of products, with Hinglish names and common misspellings, checks what is being asked for. The same product adds ${WEIGHTS.product.toFixed(2)}. A different one takes ${WEIGHTS.product.toFixed(2)} away.`,
            ],
            [
              "Details",
              `Shared sizes, colours and materials add up to ${WEIGHTS.attr}. The test showed they matter little.`,
            ],
            [
              "Decision",
              `${two(MATCH_THRESHOLD)} or more joins the pool. Anything less can start a new one. To form pools from nothing, messages are merged while the groups score at least ${two(CLUSTER_THRESHOLD)}.`,
            ],
          ].map(([k, v]) => (
            <li
              key={k}
              className="grid gap-x-6 gap-y-1 border-b border-line py-4 first:pt-0 last:border-0 sm:grid-cols-[7rem_1fr]"
            >
              <h3 className="display-4">{k}</h3>
              <p>{v}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="What this does not prove">
        <ul className="max-w-3xl space-y-3">
          {[
            "The messages are synthetic, and made alongside the matcher. Real students will write things we did not think of.",
            "Four products is a small world. More products means more near misses.",
            "It has only been tested on English and Hinglish in Latin letters. It does not read Devanagari or Tamil script.",
            "Grouping people is not the same as proving they will pay. That is what confirmation, limits and paying only after a bid are for.",
          ].map((t) => (
            <li key={t} className="flex gap-3">
              <Minus className="mt-1 size-4 shrink-0 text-soft" aria-hidden />
              {t}
            </li>
          ))}
          <li className="flex gap-3">
            <Check className="mt-1 size-4 shrink-0 text-good" aria-hidden />
            <span>
              You can rerun every number:{" "}
              <code className="bg-tint px-1.5 py-0.5 text-sm">node scripts/evaluate.ts</code> in the{" "}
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
