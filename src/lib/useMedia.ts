import { useSyncExternalStore } from "react";

/** Live media query. `server` is the answer used while prerendering. */
export function useMedia(query: string, server = false) {
  return useSyncExternalStore(
    (l) => {
      const m = matchMedia(query);
      m.addEventListener("change", l);
      return () => m.removeEventListener("change", l);
    },
    () => matchMedia(query).matches,
    () => server,
  );
}
