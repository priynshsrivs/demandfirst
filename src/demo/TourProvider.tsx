import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { ArrowLeft, ArrowRight, RotateCcw, X } from "lucide-react";
import { preloadModel } from "@/ai/engine";
import { createSeedState } from "@/data/seed";
import { store } from "@/data/store";
import { preloadPages } from "@/pages";
import { Button } from "@/ui/Button";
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
    let el: Element | null = null;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches,
      hands = ["wheel", "touchmove", "pointerdown", "keydown"];
    const place = () => {
      if (step.target === "hero") scrollTo({ top: 0 });
      else el!.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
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
        (e.target as HTMLElement).closest?.("input, textarea, select, .lens, dialog, [role=region][tabindex]")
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
        <section aria-label="Guided demo" className="tour fixed inset-x-0 bottom-0 z-50 bg-plate text-plate-ink">
          <div aria-hidden className="h-1 bg-plate-line">
            <i
              key={`${run.length}${run.index}`}
              className="tour-pace block h-full origin-left bg-plate-hot"
              style={{ animationDuration: `${run.length === "short" ? step.short : step.seconds}s` }}
            />
          </div>
          <div className="sheet-w grid gap-x-10 gap-y-3 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:py-4">
            <div aria-live="polite">
              <p className="display-3 text-[1.45rem] md:text-[1.8rem]">{step.title}</p>
              <p className="mt-1 max-w-[88ch] text-[0.9375rem] leading-snug text-plate-soft md:text-base">
                {step.body}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="num mr-1 whitespace-nowrap text-base text-plate-soft">
                <span className="sr-only">Step </span>
                {run.index + 1} of {steps.length}
              </span>
              {run.index === 0 ? (
                <Button
                  kind="quiet"
                  size="sm"
                  className="on-plate"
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
                <Button
                  kind="quiet"
                  size="icon"
                  className="on-plate"
                  aria-label="Previous step"
                  onClick={() => tour.go(run.index - 1)}
                >
                  <ArrowLeft aria-hidden />
                </Button>
              )}
              {last ? (
                <>
                  <Button
                    kind="quiet"
                    size="sm"
                    className="on-plate"
                    onClick={() => show({ length: run.length, index: 0, started: Date.now() })}
                  >
                    <RotateCcw aria-hidden />
                    Again
                  </Button>
                  <button ref={next} type="button" onClick={stop} className="on-plate-solid">
                    Explore it yourself
                  </button>
                </>
              ) : (
                <button ref={next} type="button" onClick={() => tour.go(run.index + 1)} className="on-plate-solid">
                  Next
                  <ArrowRight className="size-[1.1em]" aria-hidden />
                </button>
              )}
              <Button
                kind="quiet"
                size="icon"
                className="on-plate -mr-2.5 max-md:ml-auto"
                aria-label="End the demo"
                onClick={stop}
              >
                <X aria-hidden />
              </Button>
            </div>
          </div>
        </section>
      )}
    </TourContext.Provider>
  );
}
