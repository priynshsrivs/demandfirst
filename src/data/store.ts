// The app's state container. Three interchangeable modes share one API:
//   local  your own copy, saved in this browser and synced between its tabs
//   tour   a scripted copy for Demo mode, thrown away afterwards
//   live   a workspace on the server, shared between devices (src/live/client.ts)
import { useSyncExternalStore } from "react";
import { formatINR } from "../lib/utils.ts";
import type { PlaceName } from "./places.ts";
import * as rules from "./rules.ts";
import { createSeedState, RIVAL_FLOORS, STATE_VERSION } from "./seed.ts";
import type { AppState, Demand, Pool, Receipt, Role } from "./types.ts";

export type Mode = "local" | "tour" | "live";
export interface Notice {
  kind: "success" | "info" | "error";
  title: string;
  body?: string;
}
export interface DemandInput {
  text: string;
  limit: number;
  qty: number;
  place: PlaceName;
}

/** Everything a screen can ask for. Each call throws a RuleError with a message fit to show. */
export interface Backend {
  sendCode(phone: string): Promise<{ code: string; end: string }>;
  confirmCode(code: string): Promise<void>;
  payDeposit(): Promise<void>;
  postDemand(d: DemandInput): Promise<Demand>;
  join(poolId: string, demandId: string): Promise<void>;
  createPool(demandId: string): Promise<Pool>;
  submitQuote(poolId: string, bid: { price: number; days: number; note?: string }): Promise<void>;
  award(poolId: string): Promise<void>;
  pay(poolId: string): Promise<Receipt>;
  setRole(role: Role): void;
  reset(): Promise<void>;
}

const KEY = "df-state";
const hasStorage = typeof localStorage !== "undefined";
const channel = hasStorage && typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("demandfirst") : null;

function loadLocal(): AppState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as AppState | null;
    // Seeded times are relative, so a saved copy goes stale once the main pool's clock runs out.
    if (
      s?.version === STATE_VERSION &&
      s.pools.some((p) => p.id === "vit-hoodie" && (p.closesAt > Date.now() || p.award))
    )
      return s;
  } catch {
    /* unreadable or blocked storage: start fresh */
  }
  return createSeedState();
}

let mode: Mode = "local";
let state: AppState = hasStorage ? loadLocal() : createSeedState();
/** The shared session, kept while the guided demo covers it. */
let shared: { state: AppState; backend: Backend } | null = null;
const listeners = new Set<() => void>();
const noticeListeners = new Set<(n: Notice) => void>();
const emit = () => {
  for (const l of listeners) l();
};
export const notify = (n: Notice) => {
  for (const l of noticeListeners) l(n);
};

function set(next: AppState) {
  state = next;
  if (mode === "local") {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode: keep it in memory */
    }
    channel?.postMessage(state);
  }
  emit();
}
// The copy travels in the message itself: another tab may hear it before the browser has shared the storage.
channel?.addEventListener("message", ({ data }: MessageEvent<AppState>) => {
  if (mode === "local" && data?.version === STATE_VERSION) {
    state = data;
    emit();
  }
});

function home() {
  mode = shared ? "live" : "local";
  state = shared?.state ?? (hasStorage ? loadLocal() : createSeedState());
  emit();
}

export const store = {
  get: () => state,
  mode: () => mode,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  onNotice(l: (n: Notice) => void) {
    noticeListeners.add(l);
    return () => void noticeListeners.delete(l);
  },
  /** Demo mode: show a scripted state without touching anyone's saved copy. */
  enterTour(s: AppState) {
    cancelRivals();
    mode = "tour";
    state = s;
    emit();
  },
  /** Back to the shared session if there is one, else to this browser's own copy. */
  leaveTour() {
    cancelRivals();
    home();
  },
  enterLive(s: AppState, backend: Backend) {
    cancelRivals();
    shared = { state: s, backend };
    if (mode !== "tour") home();
  },
  /** A fresh copy of the shared session has arrived from the server. */
  receive(s: AppState) {
    if (!shared) return;
    shared.state = s;
    if (mode === "live") {
      state = s;
      emit();
    }
  },
  leaveLive() {
    shared = null;
    if (mode === "live") home();
  },
  /** The shared session's state, even while the guided demo covers it. */
  shared: () => shared?.state ?? null,
};

// Snapshot the whole immutable state and select during render, so selectors may build new arrays.
const snapshot = () => state;
export const useStore = <T>(select: (s: AppState) => T): T =>
  select(useSyncExternalStore(store.subscribe, snapshot, snapshot));
/** What the server lets you do. On your own device you play every part. */
const EVERY_PART = { admin: true, buyer: true, maker: true };
export const useSeat = () => useStore((s) => s.live?.seat ?? EVERY_PART);
const modeSnapshot = () => mode;
export const useMode = () => useSyncExternalStore(store.subscribe, modeSnapshot, modeSnapshot);

// ---------------- the in-browser backend ----------------
let pending: { code: string; end: string; expires: number; tries: number } | null = null;

const local: Backend = {
  /** Simulated SMS. The number is checked, its last two digits kept, and the rest dropped. */
  async sendCode(phone) {
    const digits = phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) throw new rules.RuleError("Enter a 10-digit Indian mobile number.");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    pending = { code, end: digits.slice(-2), expires: Date.now() + 5 * 60_000, tries: 0 };
    return { code, end: pending.end };
  },
  async confirmCode(code) {
    if (!pending || Date.now() > pending.expires)
      throw new rules.RuleError("That code has expired. Ask for a new one.");
    if (++pending.tries > 5) {
      pending = null;
      throw new rules.RuleError("Too many tries. Ask for a new code.");
    }
    if (code.trim() !== pending.code)
      throw new rules.RuleError("That code does not match. Check the message and try again.");
    const { end } = pending;
    pending = null;
    set(rules.verify(state, "otp", end));
  },
  async payDeposit() {
    set(rules.verify(state, "deposit", null));
  },
  async postDemand(d) {
    const r = rules.postDemand(state, d);
    set(r.state);
    return r.demand;
  },
  async join(poolId, demandId) {
    set(rules.join(state, poolId, demandId));
  },
  async createPool(demandId) {
    const r = rules.createPool(state, demandId);
    set(r.state);
    return r.pool;
  },
  async submitQuote(poolId, bid) {
    set(rules.submitQuote(state, poolId, state.makerId, bid));
    scheduleRival(poolId);
  },
  async award(poolId) {
    cancelRivals();
    set(rules.award(state, poolId));
  },
  async pay(poolId) {
    const r = rules.pay(state, poolId);
    set(r.state);
    return r.receipt;
  },
  setRole(role) {
    set({ ...state, role });
  },
  async reset() {
    cancelRivals();
    pending = null;
    set(createSeedState());
  },
};

const rivals = new Map<string, ReturnType<typeof setTimeout>>();
function cancelRivals() {
  for (const t of rivals.values()) clearTimeout(t);
  rivals.clear();
}
/** If you take the lead, one simulated competitor may answer a few seconds later. */
function scheduleRival(poolId: string) {
  clearTimeout(rivals.get(poolId));
  if (mode === "tour") return;
  rivals.set(
    poolId,
    setTimeout(() => {
      rivals.delete(poolId);
      const r = rules.rivalAnswer(state, poolId, RIVAL_FLOORS);
      if (!r) return;
      set(r.state);
      const rank = rules.rankedOf(r.state, poolId).find((x) => x.maker.id === state.makerId)?.rank;
      notify({
        kind: "info",
        title: `${r.maker} answered with ${formatINR(r.price)}`,
        body: rank === 1 ? "You still rank first." : `You now rank #${rank}. Bid lower or deliver sooner.`,
      });
    }, 3500),
  );
}

export const api: Backend = new Proxy(local, {
  get: (_, k: keyof Backend) => (mode === "live" && shared ? shared.backend : local)[k],
});
