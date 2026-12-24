import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { preloadModel } from "@/ai/engine";
import { createSeedState } from "@/data/seed";
import { store } from "@/data/store";
import { still } from "@/lib/motion";
import { preloadPages } from "@/pages";
import { Button } from "@/ui/Button";
import { ArrowLeft, ArrowRight, Reset, X } from "@/ui/icons";
import { cheer } from "@/ui/threads";
import { toast } from "@/ui/toast";
import { TourContext, type Tour } from "./context";
import { stepsFor } from "./steps";

type Run = { length: "full" | "short"; index: number; started: number };
const KEY = "df-tour";
const read = (): Run | null => {
  try {
    const r = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Run | null;
    return r && stepsFor(r.length)[r.index] ? r : null;
  } catch {
    return null;
  }
};
const write = (r: Run | null) => {
  try {
    if (r) sessionStorage.setItem(KEY, JSON.stringify(r));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* the demo still runs, it just cannot survive a refresh */
  }
};

export function TourProvider({ children }: { children: ReactNode }) {
  const [run, setRun] = useState<Run | null>(null);
  const go = useNavigate();
  const { pathname, key, state } = useLocation(),
    how = useNavigationType();
  const next = useRef<HTMLButtonElement>(null);

  const show = useCallback(
    (r: Run, entry: "push" | "replace" | "keep" = "push") => {
      const step = stepsFor(r.length)[r.index];
      write(r);
      toast.clear();
      store.enterTour(step.state(createSeedState(r.started)));
      setRun(r);
      if (entry !== "keep") void go(step.route, { replace: entry === "replace", state: { tour: r } });
    },
    [go],
  );
  const stop = useCallback(() => {
    write(null);
    setRun(null);
    store.leaveTour();
  }, []);

  // A refresh in the middle of the demo lands on the same step. Read after the first
  // paint, because the prerendered page knows nothing about it.
  useEffect(() => {
    const r = read();
    if (r) {
      void preloadModel();
      void preloadPages();
      show(r, "replace");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Otherwise Back would also restore an old scroll position on top of the step's own.
  const running = run !== null;
  useEffect(() => {
    history.scrollRestoration = running ? "manual" : "auto";
  }, [running]);

  // The browser's own Back and Forward buttons walk through the steps, and leave the demo at either end.
  useEffect(() => {
    if (!run || how !== "POP") return;
    const to = (state as { tour?: Run } | null)?.tour;
    if (!to) stop();
    else if (to.index !== run.index || to.length !== run.length) show(to, "keep");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = stepsFor(run?.length ?? "full"),
    step = run ? steps[run.index] : null;
  const tour = useMemo<Tour>(
    () => ({
      step,
      index: run?.index ?? 0,
      count: steps.length,
      length: run?.length ?? "full",
      start: (length = "full") => {
        void preloadModel();
        void preloadPages();
        show({ length, index: 0, started: Date.now() });
      },
      go: (index) => {
        if (run && steps[index]) show({ ...run, index });
      },
      stop,
    }),
    [run, step, steps, show, stop],
  );

  // Bring the subject of the step into view, and mark it, once its page has rendered.
  useEffect(() => {
    if (!step) return;
    let el: HTMLElement | null = null;
    const hands = ["wheel", "touchmove", "pointerdown", "keydown"];
    const place = () => {
      if (step.target === "hero") return scrollTo({ top: 0 });
      // where it will rest, which is not where it is seen while it glides in
      let top = -parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      for (let e = el; e; e = e.offsetParent as HTMLElement | null) top += e.offsetTop;
      scrollTo({ top, behavior: still() ? "auto" : "smooth" });
    };
    // What sits above may still be loading and push the subject away. Follow it until someone takes over.
    const follow = new ResizeObserver(place),
      letGo = () => follow.disconnect();
    const find = () => {
      el = document.querySelector(`[data-tour="${step.target}"]`);
      if (!el) {
        timer = setTimeout(find, 100);
        return;
      } // the model may need a while on a slow connection
      el.setAttribute("data-spot", "");
      follow.observe(document.body); // reports once at the start, which makes the first move
      if (step.cheer) timer = setTimeout(cheer, 500);
      for (const h of hands) addEventListener(h, letGo, { passive: true });
    };
    let timer = setTimeout(find, 60);
    next.current?.focus({ preventScroll: true });
    return () => {
      clearTimeout(timer);
      letGo();
      for (const h of hands) removeEventListener(h, letGo);
      el?.removeAttribute("data-spot");
    };
  }, [step, pathname]);

  useEffect(() => {
    if (!run) return;
    const key = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement).closest?.("input, textarea, select, dialog, [role=region][tabindex]")
      )
        return;
      // Arrow keys, and what presentation clickers send.
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        tour.go(run.index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        tour.go(run.index - 1);
      } else if (e.key === "Escape") stop();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [run, tour, stop]);

  const last = run ? run.index === steps.length - 1 : false;
  return (
    <TourContext.Provider value={tour}>
      {children}
      {run && step && (
        <section
          aria-label="Guided demo"
          className="tour on-deep fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-xl bg-deep text-on-deep shadow-lift"
        >
          <div aria-hidden className="h-1.5 bg-deep-line">
            <i
              key={`${run.length}${run.index}`}
              className="tour-pace block h-full origin-left bg-accent"
              style={{ animationDuration: `${run.length === "short" ? step.short : step.seconds}s` }}
            />
          </div>
          <div className="sheet-w grid gap-x-10 gap-y-3 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:py-4">
            <div aria-live="polite">
              <p className="display-3 text-[1.3rem] max-md:pr-11 md:text-[1.6rem]">{step.title}</p>
              <p className="mt-1 max-w-[88ch] text-[0.9375rem] leading-snug text-on-deep-soft md:text-[1.0625rem]">
                {step.body}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="num mr-1 whitespace-nowrap text-base text-on-deep-soft">
                <span className="sr-only">Step </span>
                {run.index + 1} of {steps.length}
              </span>
              {run.index === 0 ? (
                <Button
                  kind="deep"
                  size="sm"
                  className="max-md:px-2"
                  onClick={() =>
                    show(
                      { length: run.length === "full" ? "short" : "full", index: 0, started: run.started },
                      "replace",
                    )
                  }
                >
                  {run.length === "full" ? "60-second version" : "Full version, 3 min"}
                </Button>
              ) : (
                <Button kind="deep" size="icon" aria-label="Previous step" onClick={() => tour.go(run.index - 1)}>
                  <ArrowLeft />
                </Button>
              )}
              {last ? (
                <>
                  <Button
                    kind="deep"
                    size="sm"
                    onClick={() => show({ length: run.length, index: 0, started: Date.now() })}
                  >
                    <Reset />
                    Again
                  </Button>
                  <Button kind="sun" ref={next} onClick={stop} className="max-sm:w-full">
                    Explore it yourself
                  </Button>
                </>
              ) : (
                <Button
                  kind="sun"
                  ref={next}
                  onClick={() => tour.go(run.index + 1)}
                  className="max-md:ml-auto max-md:px-5"
                >
                  Next
                  <ArrowRight />
                </Button>
              )}
              <Button
                kind="deep"
                size="icon"
                className="md:-mr-2.5 max-md:absolute max-md:right-2.5 max-md:top-3"
                aria-label="End the demo"
                onClick={stop}
              >
                <X />
              </Button>
            </div>
          </div>
        </section>
      )}
    </TourContext.Provider>
  );
}
