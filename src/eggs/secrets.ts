// The hidden extras, and which of them this visitor has found. None of them touches a pool,
// a bid or a price, and none of them speaks while the guided demo is running.
import { useSyncExternalStore } from "react";
import { toast } from "@/ui/toast";

/** For the list in the footer: what was found, or a hint for what was not. */
export const SECRETS = {
  hoodie: {
    found: "The hoodie, poked until it changed colour.",
    hint: "The hoodie on the start page is ticklish.",
  },
  belt: {
    found: "The factory that makes first and hopes later.",
    hint: "An old cheat code still works here. On a phone, knock on our logo.",
  },
  wish: {
    found: "A wish no factory can fill.",
    hint: "Ask the buyer page for the thing every student wants.",
  },
  lost: {
    found: "The page nobody has made yet.",
    hint: "Get lost, then ask for what you find there.",
  },
  lamp: {
    found: "The light switch, and its feelings.",
    hint: "Our light switch does not like to be hurried.",
  },
  hope: {
    found: "The word we do not plan with.",
    hint: "One word in our motto should not be there. Type it, or touch it.",
  },
};
export type Secret = keyof typeof SECRETS;
export const ALL = Object.keys(SECRETS) as Secret[];

const KEY = "df-secrets",
  NONE: Secret[] = [];
const read = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? ALL.filter((id) => saved.includes(id)) : NONE;
  } catch {
    return NONE;
  }
};
let found = typeof localStorage === "undefined" ? NONE : read();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useFound = () =>
  useSyncExternalStore(
    subscribe,
    () => found,
    () => NONE,
  );

function keep(now: Secret[]) {
  found = now;
  try {
    if (now.length) localStorage.setItem(KEY, JSON.stringify(now));
    else localStorage.removeItem(KEY);
  } catch {
    /* it counts for this visit */
  }
  for (const l of listeners) l();
}
/** With "Reset demo", so the next visitor at the same screen can look for them too. */
export const forgetSecrets = () => keep(NONE);

/** Says the line, and counts the secret if it is a new one. */
export function secret(id: Secret, line: string) {
  if (document.querySelector(".tour")) return;
  if (found.includes(id)) return toast.egg(line);
  keep(ALL.filter((x) => x === id || found.includes(x)));
  const n = found.length;
  toast.egg(
    line,
    n === ALL.length
      ? `That was the last of ${n} secrets. You would make a good judge.`
      : `Secret ${n} of ${ALL.length}. ${n === 1 ? "The bottom of the page keeps count." : ""}`.trim(),
  );
}
