import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { textProblem } from "@/ai/attributes";
import { preloadModel } from "@/ai/engine";
import { onlyRefused } from "@/ai/match";
import type { PlaceName } from "@/data/places";
import { unitsOf } from "@/data/pricing";
import { useStore } from "@/data/store";
import { useTourView } from "@/demo/context";
import { DemandMap } from "@/parts/DemandMap";
import { PlaceBars } from "@/parts/asked";
import { ModelStatus, Nearest, useMatcher } from "@/parts/match";
import { PlaceMap } from "@/parts/PlaceMap";
import { formatNum } from "@/lib/utils";
import { Button } from "@/ui/Button";
import { Input, Select } from "@/ui/Field";
import { PageHead, Problem, Section } from "@/ui/bits";

const TRY = [
  "warm hodie for 8 am labs, L",
  "thermos chahiye, thanda paani",
  "keyboard for my coding table",
  "bean bag for the common room",
];

export default function MapPage() {
  const pools = useStore((s) => s.pools);
  const [text, setText] = useState(""),
    [shown, setShown] = useState("");
  const [pick, setPick] = useState("all");
  const [problem, setProblem] = useState<string | null>(null);
  const { phase, run, clear } = useMatcher();
  const view = useTourView();
  useEffect(() => {
    void preloadModel();
  }, []);
  const drop = (t: string) => {
    const p = textProblem(t);
    setText(t);
    setProblem(p);
    if (p) return clear();
    setShown(t);
    void run(t.trim());
  };
  const script = view?.demand;
  useEffect(() => {
    if (script) drop(script.text);
  }, [script]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = phase.kind === "done" ? phase.result : null;
  const landing = useMemo(
    () =>
      r ? { key: r.text, at: r.at, neighbours: r.neighbours.map((n) => n.i), poolId: r.match?.poolId ?? null } : null,
    [r],
  );
  const live = pools.filter((p) => p.status !== "delivered"),
    chosen = pick === "all" ? live : live.filter((p) => p.id === pick);
  const places = useMemo(() => {
    const t: Partial<Record<PlaceName, number>> = {};
    for (const p of chosen)
      for (const [k, n] of Object.entries(p.places) as [PlaceName, number][]) t[k] = (t[k] ?? 0) + n;
    return t;
  }, [pools, pick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="sheet-w pb-16">
      <PageHead title="1,735 messages, placed by meaning">
        Nobody sorted these into groups. The model read each message, and the ones that mean the same thing landed
        together. Add yours and watch where it goes.
      </PageHead>
      <div className="grid gap-x-12 gap-y-8 pb-14 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              drop(text);
            }}
            className="space-y-3"
            noValidate
          >
            <Input
              label="Your message"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={160}
              placeholder="something warm with a hood"
              error={problem}
            />
            <Button type="submit" className="w-full" disabled={phase.kind === "busy"}>
              {phase.kind === "busy" ? (
                "Reading it"
              ) : (
                <>
                  Put it on the map
                  <ArrowRight aria-hidden />
                </>
              )}
            </Button>
          </form>
          <ul className="mt-4 border-t border-line">
            {TRY.map((t) => (
              <li key={t}>
                <button
                  type="button"
                  onClick={() => drop(t)}
                  className="min-h-10 w-full border-b border-line py-2 text-left text-[0.9375rem] hover:bg-tint"
                >
                  {t}
                </button>
              </li>
            ))}
          </ul>
          <ModelStatus className="mt-4" />
          {phase.kind === "error" && (
            <div className="mt-5">
              <Problem title="Matching stopped" onRetry={() => drop(shown)}>
                {phase.message}
              </Problem>
            </div>
          )}
          {r && (
            <div className="enter mt-7 border-t border-edge pt-5" role="status">
              <p className="font-semibold">
                {r.match
                  ? `It joins ${pools.find((p) => p.id === r.match!.poolId)?.title}, score ${r.match.score.toFixed(2)}`
                  : onlyRefused(r)
                    ? `No pool fits. You turned down ${onlyRefused(r)}`
                    : `No pool fits. Best score ${r.scores[0]?.score.toFixed(2)}, needs ${r.threshold.toFixed(2)}`}
              </p>
              <h2 className="mt-4 font-sans text-sm font-normal text-soft">Closest messages, by similarity</h2>
              <Nearest result={r} />
            </div>
          )}
        </div>
        <div data-tour="map">
          <DemandMap landing={landing} className="mx-auto max-w-3xl" />
        </div>
      </div>
      <Section
        title="And by place"
        note={
          <>
            Verified buyers only, so a factory can plan delivery by campus.
            <Select label="Pool" value={pick} onChange={(e) => setPick(e.target.value)} className="mt-4 text-ink">
              <option value="all">All current pools</option>
              {live.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}, {formatNum(unitsOf(p))}
                </option>
              ))}
            </Select>
          </>
        }
      >
        <div className="grid items-start gap-x-12 gap-y-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <PlaceMap places={places} unit="buyers" />
          <PlaceBars places={places} unit="buyers" />
        </div>
      </Section>
    </div>
  );
}
