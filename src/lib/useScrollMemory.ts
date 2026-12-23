import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** A new page opens at its top. Back and Forward return to where you had scrolled. */
export function useScrollMemory(off: () => boolean) {
  const { key, pathname } = useLocation(),
    how = useNavigationType();
  const spots = useRef(new Map<string, number>()),
    last = useRef(pathname);
  useLayoutEffect(() => {
    // Leaving for a shorter page also scrolls; the address has changed by then, so that is not saved.
    const here = location.hash,
      save = () => {
        if (location.hash === here) spots.current.set(key, scrollY);
      };
    const y = how === "POP" ? (spots.current.get(key) ?? 0) : 0,
      moved = pathname !== last.current;
    last.current = pathname;
    let timer: ReturnType<typeof setTimeout> | undefined,
      tries = 0;
    // The page may still be growing: try again until it is tall enough, or the visitor takes over.
    const go = () => {
      scrollTo(0, y);
      if (Math.abs(scrollY - y) > 2 && tries++ < 40) timer = setTimeout(go, 50);
    };
    const stop = () => clearTimeout(timer);
    if (moved && !off()) go();
    addEventListener("scroll", save, { passive: true });
    for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, stop, { passive: true });
    return () => {
      stop();
      removeEventListener("scroll", save);
      for (const e of ["wheel", "touchstart", "keydown"]) removeEventListener(e, stop);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
