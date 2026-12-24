// When things move. How they move is in src/motion.css.
import { useCallback, useLayoutEffect, useRef } from "react";

/** True when the visitor asked for less movement. Things then jump straight to their end. */
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The curves of the style sheet, for movement that is started from code. */
export const curve = (name: "out" | "spring") =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim() || "ease-out";

let running = false,
  returning = false;
/** The start page arrives as finished HTML. Call this once the app has taken it over, or at once when there was none. */
export const appRuns = () => {
  running = true;
};
/** Somebody may be reading it already: it was on the screen, or above it, before the app ran. */
const inUse = (el: Element) => !running && el.getBoundingClientRect().top < innerHeight;
// Back and Forward show a page the way it was left. Heard before the router hears it.
if (typeof addEventListener === "function")
  addEventListener("popstate", () => {
    returning = true;
    setTimeout(() => {
      returning = false;
    }, 300);
  });

let eye: IntersectionObserver | undefined;
const waiting = new Map<Element, () => void>();
/** Calls back once, the first time some of the element is on the screen. Returns a way to stop. */
export function onceSeen(el: Element, then: () => void) {
  eye ??= new IntersectionObserver(
    (all) => {
      for (const { isIntersecting, target } of all)
        if (isIntersecting) {
          const go = waiting.get(target);
          forget(target);
          go?.();
        }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  waiting.set(el, then);
  eye.observe(el);
  return () => forget(el);
}
const forget = (el: Element) => {
  eye?.unobserve(el);
  waiting.delete(el);
};

/**
 * A ref. Marks an element data-in="wait" until it is on the screen, then data-in="yes".
 * The style sheet decides what either one looks like. Nothing is marked without
 * JavaScript or when less movement is wanted, and what was already painted stays as it is.
 */
export function whenSeen(el: HTMLElement | null) {
  if (!el || returning || still() || inUse(el)) return;
  el.dataset.in = "wait";
  const show = () => {
    el.dataset.in = "yes";
  };
  let stop = () => {};
  // By the next frame the page has scrolled to its place. What is on the screen then starts at once, without an empty frame.
  const frame = requestAnimationFrame(() => {
    const { top, bottom } = el.getBoundingClientRect();
    if (top < innerHeight && bottom > 0) show();
    else stop = onceSeen(el, show);
  });
  return () => {
    cancelAnimationFrame(frame);
    stop();
    delete el.dataset.in;
  };
}

/** A ref for a text box: the first time it is seen, its example is written out the way somebody would type it. */
export function typeOut(el: HTMLInputElement | null) {
  if (!el || returning || still() || inUse(el)) return;
  const all = el.placeholder;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = (n: number) => {
    el.placeholder = all.slice(0, n);
    if (n < all.length) timer = setTimeout(write, all[n] === " " ? 90 : 42, n + 1);
  };
  if (el.getBoundingClientRect().top > innerHeight) el.placeholder = "";
  const stop = onceSeen(el, () => {
    timer = setTimeout(write, 500, 1);
  });
  return () => {
    stop();
    clearTimeout(timer);
    el.placeholder = all;
  };
}

const left = new Map<string, { box: DOMRect; at: number }>();
/**
 * A ref for one thing that shows up in two places: a product in the list and on its own page,
 * or the highlight behind the chosen tab. It glides from where it was to where it is now.
 */
export function useGlide(name: string | undefined, kind: "picture" | "pill" = "pill") {
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (!el || !name) return;
      const from = left.get(name);
      left.delete(name);
      if (from && performance.now() - from.at < 1000 && !still()) {
        // It was here all along, so it does not come in again, and neither does the card it sits in.
        el.style.animation = "none";
        if (kind === "picture") el.closest("li")?.style.setProperty("animation", "none");
        requestAnimationFrame(() => {
          const a = from.box,
            b = el.getBoundingClientRect();
          if (!a.width || !b.width || a.bottom < 0 || a.top > innerHeight) return;
          const x = a.width / b.width,
            y = a.height / b.height,
            to = `translate(${a.x + a.width / 2 - b.x - b.width / 2}px, ${a.y + a.height / 2 - b.y - b.height / 2}px)`;
          el.animate(
            [{ transform: `${to} scale(${kind === "pill" ? `${x}, ${y}` : Math.sqrt(x * y)})` }, { transform: "none" }],
            { duration: kind === "pill" ? 420 : 650, easing: curve("out") },
          );
        });
      }
      return () => {
        left.set(name, { box: el.getBoundingClientRect(), at: performance.now() });
      };
    },
    [name, kind],
  );
  return name ? ref : undefined;
}

/** A ref. The element gives a small jump when its value changes, so a change made on another screen is noticed. */
export function useBump<T extends HTMLElement>(value: string | number | undefined) {
  const ref = useRef<T>(null),
    was = useRef(value);
  useLayoutEffect(() => {
    if (was.current === value) return;
    was.current = value;
    if (!still())
      ref.current?.animate([{ transform: "scale(1.35)" }, { transform: "none" }], {
        duration: 600,
        easing: curve("spring"),
      });
  }, [value]);
  return ref;
}
