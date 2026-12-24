import { Fragment, useEffect, useRef, type FormEvent, type PointerEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { preloadModel } from "@/ai/engine";
import { preloadPages } from "@/pages";
import { useTour } from "@/demo/context";
import type { PoolIcon } from "@/data/catalog";
import evaluation from "@/data/evaluation.json";
import scoreData from "@/data/landing-scores.json";
import { RIVALS } from "@/data/rivals";
import { MAX_TEXT } from "@/data/rules";
import story from "@/data/story.json";
import { Garment } from "@/landing/art";
import { Story } from "@/landing/Story";
import { F1Chart } from "@/parts/F1Chart";
import { appRuns, still, typeOut, whenSeen } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/Button";
import { ArrowRight, People, Play } from "@/ui/icons";
import { Product } from "@/ui/Product";

const POOL: Record<string, { name: string; icon: PoolIcon }> = {
  "vit-hoodie": { name: "VIT hoodie pool", icon: "hoodie" },
  "campus-bottles": { name: "Campus bottle pool", icon: "bottle" },
  "bulk-notebooks": { name: "Notebook pool", icon: "notebook" },
  "lab-keyboards": { name: "Keyboard pool", icon: "keyboard" },
};
/** Five of the messages behind the hoodie order, all asking for the same thing. */
const SAID = [368, 183, 256, 173, 424].map((id) => story.texts.find(([i]) => i === id)![1] as string);

/** What is in a form's text box. Asked of the page, not of React, so words typed before the script arrived count too. */
const typed = (e: FormEvent<HTMLFormElement>) => e.currentTarget.querySelector("input")!.value.trim();

/** The words of a heading, each in its own box, so they can come in one after another. The heading's label keeps them one sentence for a screen reader. */
const Said = ({ children }: { children: string }) =>
  children.split(" ").map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={`w i-${i}`} data-egg={word === "hope" ? word : undefined}>
        {word}
      </span>
    </Fragment>
  ));
/** The heading of a part of the page. `how` names the way its words arrive, in motion.css. */
const Title = ({
  id,
  how,
  className,
  children,
}: {
  id: string;
  how?: string;
  className?: string;
  children: string;
}) => (
  <h2 id={id} ref={whenSeen} aria-label={children} className={cn("words display-2", how, className)}>
    <Said>{children}</Said>
  </h2>
);

const HOODIE = "(min-width: 1024px) 30rem, 74vw"; // how wide the picture is drawn
const PROBLEM = "Don’t manufacture and hope people buy.",
  IDEA = "Find buyers, then manufacture.";

/** Acts out the tagline: first the buyers' messages arrive, and only then is the hoodie made. */
function Hero() {
  const go = useNavigate();
  const { start } = useTour();
  const crowd = useRef<HTMLDivElement>(null);
  // Near things follow the pointer a little and the hoodie leans the other way, which gives the picture depth.
  const lean = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || still()) return;
    const b = e.currentTarget.getBoundingClientRect(),
      s = crowd.current!.style;
    s.setProperty("--x", (((e.clientX - b.left) / b.width) * 2 - 1).toFixed(3));
    s.setProperty("--y", (((e.clientY - b.top) / b.height) * 2 - 1).toFixed(3));
  };
  const ask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void go("/buyer", { state: { text: typed(e) } });
  };
  return (
    <section aria-labelledby="hero-h" data-tour="hero" className="opening overflow-x-clip bg-hero" onPointerMove={lean}>
      <div className="sheet-w grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-9 pb-12 pt-6 lg:min-h-[min(46rem,calc(100svh-4rem))] lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)] lg:py-8">
        <div>
          <h1 id="hero-h" aria-label={`${PROBLEM} ${IDEA}`}>
            <span className="problem display-2 mb-2.5 block text-[clamp(1.4rem,1.1rem+1.3vw,2.05rem)] text-hero-soft lg:mb-4">
              <Said>{PROBLEM}</Said>
            </span>{" "}
            <span className="idea display-1 block">
              <Said>{IDEA}</Said>
            </span>
          </h1>
          <p className="mt-5 max-w-[44ch] text-[1.125rem] leading-relaxed lg:mt-6 lg:text-[1.1875rem]">
            Say what you want in your own words. We find everyone who wants the same thing, and factories compete to
            make it.
          </p>
          <form onSubmit={ask} className="mt-6 max-w-xl lg:mt-8">
            <label htmlFor="hero-t" className="mb-2 block font-semibold">
              What do you want made?
            </label>
            <div className="flex gap-2 rounded-xl bg-surface p-2 shadow-lift">
              <input
                id="hero-t"
                maxLength={MAX_TEXT}
                placeholder="Navy college hoodie"
                autoComplete="off"
                enterKeyHint="go"
                className="min-h-12 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-[1.0625rem] text-ink"
              />
              <Button type="submit" className="rounded-lg max-sm:px-4">
                Ask for it
                <ArrowRight className="max-xs:hidden" />
              </Button>
            </div>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <Button kind="line" size="lg" className="max-xs:w-full" onClick={() => start("full")}>
              <Play />
              Run the demo
            </Button>
            <p className="text-[0.9375rem] font-medium">The whole idea in under 3 minutes</p>
          </div>
        </div>
        <div ref={crowd} className="crowd" data-egg="hoodie">
          <div className="garment">
            {/* its outline, for as long as nobody has made it */}
            <Garment eager sizes={HOODIE} alt="" className="wish" />
            <Garment eager sizes={HOODIE} alt="A navy hoodie with VIT across the chest" className="made" />
            <span aria-hidden className="loom" />
          </div>
          <ul aria-label="Some of the messages behind one order">
            {SAID.map((t, i) => (
              <li key={t} className={cn("say", `say-${i + 1}`, i % 2 === 1 && "right")}>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <p className="say-sum">
            <People className="shrink-0 text-[2.1rem]" />
            <span className="leading-tight">
              <span className="block font-display text-[1.0625rem] font-bold tracking-[-0.02em]">
                500 buyers, one order
              </span>
              <span className="mt-0.5 block text-[0.9375rem]">
                <span className="num">₹640.50</span> each, fee included
              </span>
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

function Words() {
  return (
    <section aria-labelledby="words-h" className="sheet-w pt-20 lg:pt-28">
      <div className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-end">
        <Title id="words-h" how="scattered">
          Different words, same order. Similar words, different order.
        </Title>
        <p ref={whenSeen} className="rises max-w-[56ch] text-soft">
          Meaning alone would put a VIT t-shirt in the hoodie pool: it scores 0.65 of 1. So the score also checks which
          product is being asked for. A message joins a pool at {scoreData.threshold} or more.
        </p>
      </div>
      <div ref={whenSeen} className="rises sorted panel mt-8 p-4 xs:p-5 sm:p-8">
        <table className="sheet-table">
          <caption className="sr-only">Six messages and their real scores against the hoodie pool</caption>
          <thead>
            <tr>
              <th scope="col">Someone writes</th>
              <th scope="col" className="r max-md:hidden">
                Meaning
              </th>
              <th scope="col" className="r">
                Hoodie score
              </th>
              <th scope="col" className="max-md:hidden md:pl-10">
                Goes to
              </th>
            </tr>
          </thead>
          <tbody>
            {scoreData.scores.map((s) => {
              const pool = s.matched ? POOL[s.best.pool] : null,
                here = s.matched && s.best.pool === "vit-hoodie";
              const picture = (size: string) =>
                pool ? (
                  <Product icon={pool.icon} sizes="4rem" className={cn(size, here && "bg-accent")} />
                ) : (
                  <span className={cn(size, "block rounded-lg border-2 border-dashed border-rim")} />
                );
              return (
                <tr key={s.text}>
                  <td className="align-middle!">
                    <span className="asked inline-block max-w-[34ch] rounded-xl rounded-bl-[0.3rem] bg-tint px-4 py-2.5 leading-snug">
                      {s.text}
                    </span>
                    <span className="goes mt-2.5 flex items-center gap-2.5 font-semibold md:hidden">
                      {picture("size-10 rounded-md")}
                      {pool?.name ?? "No pool yet"}
                    </span>
                  </td>
                  <td className="r num align-middle! text-lg text-soft max-md:hidden">
                    <span className="scored inline-block">{s.cos.toFixed(2)}</span>
                  </td>
                  <td className="r align-middle! max-md:align-top!">
                    <span
                      className={cn(
                        "scored num inline-block rounded-md px-2.5 py-1.5 text-lg leading-none",
                        here ? "bg-accent font-bold text-on-accent" : "text-soft",
                      )}
                    >
                      {s.hoodie.toFixed(2)}
                    </span>
                  </td>
                  <td className="align-middle! max-md:hidden md:pl-10">
                    <span className="goes flex items-center gap-3.5 whitespace-nowrap font-semibold">
                      {picture("size-14")}
                      {pool?.name ?? "No pool yet"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-5 text-[0.9375rem] text-soft">
          Real outputs of all-MiniLM-L6-v2 and our scoring rule, saved by a script in the repository.
        </p>
      </div>
    </section>
  );
}

function Tested() {
  const h = evaluation.methods.hybrid.routing;
  return (
    <section
      aria-labelledby="tested-h"
      className="sheet-w grid gap-x-12 gap-y-8 pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:pt-28"
    >
      <div>
        <Title id="tested-h">We tested it against plain keyword search.</Title>
        <p ref={whenSeen} className="rises mt-5 max-w-[54ch] text-soft">
          The test is {evaluation.total} labelled, synthetic messages: typos, Hinglish, vague wishes, near-misses and
          noise. Half set the weights. These scores come from the other half, which the system had never seen.
        </p>
        <p ref={whenSeen} className="rises mt-3 max-w-[54ch] text-soft">
          Using both scores highest, with {h.tp} of {evaluation.testWithPool} messages sent to the right pool and {h.fp}{" "}
          sent to a wrong one. The ranges overlap, so on this small set we cannot promise it always beats keywords.
        </p>
        <Link to="/ai" className="link mt-5 inline-flex items-center gap-1.5 font-semibold">
          See every result, and the mistakes
          <ArrowRight />
        </Link>
      </div>
      <div ref={whenSeen} className="rises panel p-5 sm:p-8">
        <F1Chart />
      </div>
    </section>
  );
}

function Compare() {
  return (
    <section aria-labelledby="cmp-h" className="sheet-w pt-20 lg:pt-28">
      <Title id="cmp-h" how="reversed" className="max-w-[24ch]">
        Reverse commerce is not new. Reading scattered demand is our part.
      </Title>
      <div ref={whenSeen} className="rises compared panel mt-8 p-2 sm:p-3">
        <table className="sheet-table max-md:block md:[&_tr>*:first-child]:pl-5 md:[&_tr>*:last-child]:pr-5">
          <caption className="sr-only">How similar services bring buyers and makers together</caption>
          <thead className="max-md:sr-only">
            <tr>
              <th scope="col" className="pt-4!">
                Service
              </th>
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
                  "max-md:block max-md:border-b max-md:border-line max-md:px-4 max-md:py-4 max-md:last:border-0",
                  !r.source &&
                    "font-medium max-md:rounded-lg max-md:border-0 max-md:bg-accent-tint md:[&>*]:border-0! md:[&>*]:bg-accent-tint md:[&>*:first-child]:rounded-l-lg md:[&>*:last-child]:rounded-r-lg",
                )}
              >
                <th scope="row" className="max-md:block max-md:border-0! max-md:pt-0! md:w-52 md:py-4!">
                  <span className="display-4 block">{r.name}</span>
                  {r.source && (
                    <a href={r.source.url} className="link text-[0.9375rem] font-normal">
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
                    className="leading-snug max-md:grid max-md:grid-cols-[5.5rem_1fr] max-md:gap-3 max-md:border-0! max-md:py-1! md:py-4!"
                  >
                    <span className="text-[0.9375rem] text-soft md:hidden">{k}</span>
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
  return (
    <section aria-labelledby="try-h" className="px-2 pb-2 pt-20 sm:sheet-w sm:pb-16 lg:pt-28">
      <form
        ref={whenSeen}
        className="opens on-sun grid gap-x-12 gap-y-7 rounded-2xl bg-accent px-5 py-10 text-on-accent sm:p-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end lg:p-16"
        onSubmit={(e) => {
          e.preventDefault();
          void go("/ai", { state: { text: typed(e) } });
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
          <label htmlFor="try-t" className="mb-2 block font-semibold">
            Type any message
          </label>
          <div className="flex flex-col gap-2 rounded-xl bg-surface p-2 sm:flex-row">
            <input
              id="try-t"
              ref={typeOut}
              maxLength={MAX_TEXT}
              placeholder="warm hodie for 8 am labs, L, 750 tak"
              autoComplete="off"
              enterKeyHint="go"
              className="min-h-13 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-[1.0625rem] text-ink"
            />
            <Button type="submit" size="lg">
              See where it goes
              <ArrowRight />
            </Button>
          </div>
          <p className="mt-5 font-medium">
            Not alone?{" "}
            <Link to="/live" className="font-semibold underline decoration-2 underline-offset-4 hover:decoration-4">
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
  useEffect(appRuns, []);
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
