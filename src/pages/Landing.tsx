import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Minus, Play } from "lucide-react";
import { preloadModel } from "@/ai/engine";
import { preloadPages } from "@/pages";
import { useTour } from "@/demo/context";
import evaluation from "@/data/evaluation.json";
import scoreData from "@/data/landing-scores.json";
import { RIVALS } from "@/data/rivals";
import story from "@/data/story.json";
import { COSTS } from "@/landing/art";
import { Story } from "@/landing/Story";
import { XrayHoodie, type LensHandle } from "@/landing/XrayHoodie";
import { F1Chart } from "@/parts/F1Chart";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/ui/Button";

const POOL_NAME: Record<string, string> = {
  "vit-hoodie": "VIT hoodie pool",
  "campus-bottles": "Campus bottle pool",
  "bulk-notebooks": "Notebook pool",
  "lab-keyboards": "Keyboard pool",
};

function Hero() {
  const [part, setPart] = useState("sewing");
  const lens = useRef<LensHandle>(null);
  const { start } = useTour();
  const onPart = useCallback((id: string) => setPart(id), []);
  return (
    <section
      aria-labelledby="hero-h"
      data-tour="hero"
      className="sheet-w grid gap-x-10 gap-y-10 pb-16 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:pt-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)_15.5rem] xl:gap-x-10"
    >
      <div className="lg:self-end xl:self-center">
        <h1 id="hero-h" className="display-1 text-[clamp(2.75rem,1.4rem+4.4vw,4.7rem)]">
          <span className="text-soft">Don’t manufacture and hope people buy.</span> Find buyers, then manufacture.
        </h1>
        <p className="mt-6 max-w-[46ch] text-lg text-soft">
          People say what they want in their own words. DemandFirst finds everyone who wants the same thing, and lets
          manufacturers bid to make it.
        </p>
        <div className="mt-7 flex flex-wrap gap-3 max-sm:*:flex-1 max-sm:*:px-3">
          <ButtonLink to="/buyer" size="lg">
            Write a demand
            <ArrowRight aria-hidden />
          </ButtonLink>
          <Button kind="line" size="lg" onClick={() => start("full")}>
            <Play aria-hidden />
            Run the demo
          </Button>
        </div>
      </div>
      <div className="lg:row-span-2 lg:self-center xl:-mx-9 xl:row-span-1">
        <XrayHoodie part={part} onPart={onPart} handle={lens} />
      </div>
      <div className="xl:self-center">
        <h2 className="display-4">What ₹610 pays for</h2>
        <p id="xray-what" className="mt-1.5 text-sm text-soft">
          Move the lens, or pick a line. In the <span className="whitespace-nowrap">X-ray</span> the cloth is woven from
          the buyers’ own messages.
        </p>
        <ul className="mt-4 border-t border-edge">
          {COSTS.map((c) => {
            const row = (
              <>
                <span className="min-w-0 text-balance">{c.name}</span>
                <span className="num text-lg leading-none">₹{c.cost}</span>
              </>
            );
            const look =
              "grid w-full grid-cols-[minmax(0,1fr)_auto] content-center items-baseline gap-3 border-b border-line py-2 text-left text-[0.9375rem] leading-tight";
            return (
              <li key={c.id}>
                {c.at.length ? (
                  <button
                    type="button"
                    aria-pressed={part === c.id}
                    onClick={() => lens.current?.goTo(c.id)}
                    className={cn(
                      look,
                      "min-h-11 border-l-[3px] border-l-transparent pl-2.5 pr-1 hover:bg-tint",
                      part === c.id && "border-l-accent bg-tint font-medium",
                    )}
                  >
                    {row}
                  </button>
                ) : (
                  <div className={cn(look, "min-h-11 pl-[0.8rem] pr-1 text-soft")}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2.5 text-[0.8125rem] text-soft">An example cost sheet, not a factory’s.</p>
        <details className="group mt-3 text-sm">
          <summary className="link inline-block">Read the X-ray as text</summary>
          <div className="mt-2 space-y-2 text-soft">
            <p>
              A front view of a pullover hoodie. Overlock seams glow at the shoulders, armholes and sides, a double
              lockstitch runs around the kangaroo pocket, and satin stitches fill the letters VIT. Ribbed bands close
              the cuffs and hem. The fleece is covered in lines from the 500 demands behind the order, such as:
            </p>
            <ul className="space-y-1">
              {[3, 9, 14, 21].map((i) => (
                <li key={i}>“{story.texts[i][1]}”</li>
              ))}
            </ul>
          </div>
        </details>
      </div>
    </section>
  );
}

function Words() {
  return (
    <section aria-labelledby="words-h" className="border-t border-edge">
      <div className="sheet-w grid gap-x-12 gap-y-8 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:py-24">
        <div>
          <h2 id="words-h" className="display-2">
            Different words, same order. Similar words, different order.
          </h2>
          <p className="mt-5 max-w-[44ch] text-soft">
            Meaning alone would put a VIT t-shirt in the hoodie pool: it scores 0.65 of 1. So the score also checks
            which product is being asked for. A message joins a pool at {scoreData.threshold} or more.
          </p>
          <p className="mt-3 max-w-[44ch] text-sm text-soft">
            These are real outputs of all-MiniLM-L6-v2 and our scoring rule, saved by a script in the repository.
          </p>
        </div>
        <table className="sheet-table">
          <caption className="sr-only">Six messages and their real scores against the hoodie pool</caption>
          <thead>
            <tr>
              <th scope="col">Someone writes</th>
              <th scope="col" className="r max-sm:hidden">
                Meaning
              </th>
              <th scope="col" className="r">
                Hoodie score
              </th>
              <th scope="col" className="max-sm:hidden sm:pl-4">
                Goes to
              </th>
            </tr>
          </thead>
          <tbody>
            {scoreData.scores.map((s) => {
              const here = s.matched && s.best.pool === "vit-hoodie";
              const icon = s.matched ? (
                <Check className={cn("size-4", here ? "text-good" : "text-soft")} aria-hidden />
              ) : (
                <Minus className="size-4 text-soft" aria-hidden />
              );
              return (
                <tr key={s.text}>
                  <td className="max-w-[34ch] sm:text-base">
                    {s.text}
                    <span className="mt-1 flex items-center gap-1.5 text-sm text-soft sm:hidden">
                      {icon}
                      {s.matched ? POOL_NAME[s.best.pool] : "No pool yet"}
                    </span>
                  </td>
                  <td className="r num text-lg text-soft max-sm:hidden">{s.cos.toFixed(2)}</td>
                  <td className={cn("r num text-xl", here ? "font-bold text-accent" : "text-soft")}>
                    {s.hoodie.toFixed(2)}
                  </td>
                  <td className="whitespace-nowrap max-sm:hidden sm:pl-4">
                    <span className="flex items-baseline gap-2 *:[svg]:self-center">
                      {icon}
                      {s.matched ? POOL_NAME[s.best.pool] : "No pool yet"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Tested() {
  const h = evaluation.methods.hybrid.routing;
  return (
    <section aria-labelledby="tested-h" className="border-t border-edge bg-surface">
      <div className="sheet-w grid gap-x-12 gap-y-8 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <h2 id="tested-h" className="display-2">
            We tested it against plain keyword search.
          </h2>
          <p className="mt-5 max-w-[50ch] text-soft">
            The test is {evaluation.total} labelled, synthetic messages: typos, Hinglish, vague wishes, near-misses and
            noise. Half set the weights. These scores come from the other half, which the system had never seen.
          </p>
          <p className="mt-3 max-w-[50ch] text-soft">
            Using both scores highest, with {h.tp} of {evaluation.testWithPool} messages sent to the right pool and{" "}
            {h.fp} sent to a wrong one. The ranges overlap, so on this small set we cannot promise it always beats
            keywords.
          </p>
          <Link to="/ai" className="link mt-5 inline-flex items-center gap-1.5 font-medium">
            See every result, and the mistakes
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <F1Chart className="[--plot:var(--surface)] lg:pt-2" />
      </div>
    </section>
  );
}

function Compare() {
  return (
    <section aria-labelledby="cmp-h" className="border-t border-edge">
      <div className="sheet-w py-16 lg:py-24">
        <h2 id="cmp-h" className="display-2 max-w-[22ch]">
          Reverse commerce is not new. Reading scattered demand is our part.
        </h2>
        <table className="sheet-table mt-9 max-md:block">
          <caption className="sr-only">How similar services bring buyers and makers together</caption>
          <thead className="max-md:sr-only">
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Who starts</th>
              <th scope="col">How buyers come together</th>
              <th scope="col">How the price is set</th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {RIVALS.map((r) => (
              <tr
                key={r.name}
                className={cn(
                  "max-md:block max-md:border-b max-md:border-line max-md:py-4 max-md:last:border-0",
                  !r.source && "font-medium",
                )}
              >
                <th
                  scope="row"
                  className={cn(
                    "md:w-48 max-md:block max-md:border-0! text-base! font-semibold! md:py-4!",
                    !r.source && "text-accent!",
                  )}
                >
                  {r.name}
                  {r.source && (
                    <a href={r.source.url} className="link block text-[0.8125rem] font-normal">
                      {r.source.label}
                    </a>
                  )}
                </th>
                {(
                  [
                    ["Who starts", r.starts],
                    ["Buyers", r.together],
                    ["Price", r.price],
                  ] as const
                ).map(([k, v]) => (
                  <td
                    key={k}
                    className="md:py-4! max-md:grid max-md:grid-cols-[5.5rem_1fr] max-md:gap-3 max-md:border-0! max-md:py-1!"
                  >
                    <span className="text-sm text-soft md:hidden">{k}</span>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TryIt() {
  const go = useNavigate();
  const [text, setText] = useState("");
  return (
    <section aria-labelledby="try-h" className="border-t border-edge bg-accent text-on-accent">
      <form
        className="sheet-w grid gap-x-12 gap-y-7 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end lg:py-24"
        onSubmit={(e) => {
          e.preventDefault();
          void go("/ai", { state: { text: text.trim() } });
        }}
      >
        <div>
          <h2 id="try-h" className="display-2">
            Now try to fool it.
          </h2>
          <p className="mt-4 max-w-[42ch]">
            Misspell it, mix languages, ask for something odd. You will see where it goes, why, and what would have
            changed the answer.
          </p>
        </div>
        <div>
          <label htmlFor="try-t" className="mb-2 block font-medium">
            What do you want made?
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="try-t"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={160}
              placeholder="warm hodie for 8 am labs, L, 750 tak"
              className="min-h-13 min-w-0 flex-1 rounded-sm border border-on-accent bg-surface px-4 text-lg text-ink focus-visible:outline-on-accent"
            />
            <button
              type="submit"
              className="inline-flex min-h-13 items-center justify-center gap-2 rounded-sm bg-ink px-6 font-medium text-bg hover:underline focus-visible:outline-on-accent"
            >
              See where it goes
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </div>
          <p className="mt-5">
            Not alone?{" "}
            <Link
              to="/live"
              className="font-medium underline underline-offset-4 hover:decoration-2 focus-visible:outline-on-accent"
            >
              Share one order with every phone in the room
            </Link>
            .
          </p>
        </div>
      </form>
    </section>
  );
}

/** On a computer with a good connection, fetch the model and the other screens once somebody moves, so the demo can lose the Wi-Fi. */
function useHeadStart() {
  useEffect(() => {
    const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (
      !matchMedia("(min-width: 64rem) and (pointer: fine)").matches ||
      net?.saveData ||
      /[23]g/.test(net?.effectiveType ?? "")
    )
      return;
    const events = ["pointermove", "keydown", "wheel"],
      off = () => events.forEach((e) => removeEventListener(e, go));
    const go = () => {
      off();
      void preloadModel();
      void preloadPages();
    };
    events.forEach((e) => addEventListener(e, go, { passive: true }));
    return off;
  }, []);
}

export default function Landing() {
  useHeadStart();
  return (
    <>
      <Hero />
      <Story />
      <Words />
      <Tested />
      <Compare />
      <TryIt />
    </>
  );
}
