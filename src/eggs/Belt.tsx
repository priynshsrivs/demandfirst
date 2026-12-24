import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PoolIcon } from "@/data/catalog";
import { still } from "@/lib/motion";
import { ButtonLink } from "@/ui/Button";
import { X } from "@/ui/icons";
import { Product } from "@/ui/Product";

const THINGS: PoolIcon[] = ["package", "hoodie", "bottle", "notebook", "tshirt", "keyboard"];
const MADE = 36;

/** Our idea the wrong way round: a belt full of things that nobody asked for. */
export function Belt({ onClose }: { onClose: () => void }) {
  const [quiet] = useState(still);
  const [made, setMade] = useState(quiet ? MADE : 0);
  const strip = useRef<HTMLUListElement>(null),
    shut = useRef<HTMLButtonElement>(null),
    close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null,
      key = (e: KeyboardEvent) => {
        if (e.key === "Escape") close.current();
      };
    shut.current!.focus({ preventScroll: true });
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      back?.focus?.({ preventScroll: true });
    };
  }, []);

  // One long strip that starts slowly, runs too fast, and stops with nobody at the end of it.
  useLayoutEffect(() => {
    if (quiet) return;
    const el = strip.current!,
      wide = el.scrollWidth,
      run = el.animate(
        [{ transform: `translateX(${innerWidth}px)` }, { transform: `translateX(${innerWidth - wide}px)` }],
        {
          duration: 9000,
          easing: "cubic-bezier(0.45, 0, 0.3, 1)",
          fill: "both",
        },
      );
    let frame = 0;
    const count = () => {
      const inside = innerWidth - el.getBoundingClientRect().left;
      setMade(Math.min(MADE, Math.max(0, Math.floor((inside / wide) * MADE))));
      if (run.playState !== "finished") frame = requestAnimationFrame(count);
      else setMade(MADE);
    };
    frame = requestAnimationFrame(count);
    return () => {
      cancelAnimationFrame(frame);
      run.cancel();
    };
  }, [quiet]);

  return (
    <section
      aria-labelledby="belt-h"
      className="belt fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-xl shadow-lift"
    >
      <div className="sheet-w flex items-start gap-x-6 pt-5 sm:pt-6">
        <div className="min-w-0 flex-1">
          <h2 id="belt-h" className="display-3">
            Make first, hope later
          </h2>
          <p className="mt-1">
            Made <span className="num inline-block min-w-[2ch] text-xl font-bold">{made}</span>, ordered{" "}
            <span className="num text-xl font-bold">0</span>
          </p>
        </div>
        <ButtonLink to="/buyer" kind="sun" size="sm" className="rounded-full max-sm:hidden" onClick={onClose}>
          Find buyers first
        </ButtonLink>
        <button
          ref={shut}
          type="button"
          onClick={onClose}
          aria-label="Stop the factory"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full bg-surface"
        >
          <X className="size-4.5" />
        </button>
      </div>
      <ul ref={strip} aria-hidden className="flex w-max items-end">
        {Array.from({ length: MADE }, (_, i) => (
          <li key={i} className="w-32 shrink-0 text-center sm:w-40">
            <span className="inline-block rounded-sm bg-surface px-2 py-0.5 text-[0.8125rem] font-semibold">
              for nobody
            </span>
            <Product
              icon={THINGS[i % THINGS.length]}
              eager
              sizes="10rem"
              className="mx-auto -mb-2 -mt-1 w-28 bg-transparent sm:w-36"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
