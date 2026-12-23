// The shared session as the rest of the app sees it: off, connecting, or on.
// The code that talks to the server is loaded only when somebody needs it.
import { useSyncExternalStore } from "react";
import type { LiveInfo } from "@/data/types";

/** push: told about changes at once. poll: asking every few seconds. lost: no answer from the server. */
export type Link = "push" | "poll" | "lost";
/** line: a whole room is joining from one network, and the server lets them in one by one. */
export type Session = { kind: "off" } | { kind: "opening"; line?: boolean } | { kind: "on"; link: Link };

const KEY = "df-live";
let now: Session = { kind: "off" };
const listeners = new Set<() => void>();
const get = () => now;
export const setSession = (s: Session) => {
  if (JSON.stringify(s) === JSON.stringify(now)) return;
  now = s;
  for (const l of listeners) l();
};
export const useSession = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    get,
    get,
  );

/** The workspace this browser belongs to, so a refresh finds its way back. */
export const remembered = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (id: string | null) => {
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: the session lasts until the tab closes */
    }
  },
};

const client = () => import("./client");
async function opening<T>(work: () => Promise<T>): Promise<T> {
  const before = now;
  setSession({ kind: "opening" });
  try {
    return await work();
  } catch (e) {
    setSession(before);
    throw e;
  }
}
/** Start a new shared session with yourself as its host. */
export const openSession = () => opening(async () => (await client()).open());
/** Take a seat in somebody else's session. */
export const enterSession = (code: string): Promise<LiveInfo> => opening(async () => (await client()).enter(code));
export const leaveSession = async () => (await client()).leave();
/** Pick up where this browser left off. Silent when there is nothing to pick up. */
export const resumeSession = async () => {
  if (remembered.get() && now.kind === "off") await opening(async () => (await client()).resume()).catch(() => {});
};
/** Send something the server must refuse, and return what it said. */
export const probe = async (which: string) => (await client()).probe(which);
