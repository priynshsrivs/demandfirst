// Demo-mode command bus. The tour queues a command, navigates, and the page that
// owns the command consumes it once mounted (pages are lazy-loaded, so a plain
// event could fire before anyone is listening).
import { useEffect, useRef } from "react";

export type DemoCommand = "buyer:prefill" | "buyer:match" | "buyer:join" | "buyer:pay" | "admin:award";
let pending: DemoCommand | null = null;
const subs = new Set<(c: DemoCommand) => boolean>();

export function sendDemoCommand(c: DemoCommand) {
  pending = c;
  for (const s of subs) if (s(c)) { pending = null; return; }
}

export function useDemoCommand(name: DemoCommand, handler: () => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const fn = (c: DemoCommand) => {
      if (c !== name) return false;
      setTimeout(() => ref.current(), 250);
      return true;
    };
    subs.add(fn);
    if (pending === name) { pending = null; fn(name); }
    return () => { subs.delete(fn); };
  }, [name]);
}
