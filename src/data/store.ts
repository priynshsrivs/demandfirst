// Local mock API. State lives in localStorage and is synced across tabs with
// BroadcastChannel, so a buyer tab and a manufacturer tab update live side by side.
import { useSyncExternalStore } from "react";
import { extractAttributes } from "@/lib/attributes";
import { priceToWin, rankQuotes } from "@/lib/ranking";
import { createSeedState, PLACES, STATE_VERSION, type PlaceName } from "./seed";
import { COMMISSION_RATE, type Activity, type Demand, type DemoState, type Pool, type Quote, type Role } from "./types";

const KEY = "df-state";
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("demandfirst") : null;

function load(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as DemoState;
      if (s.version === STATE_VERSION) return s;
    }
  } catch {
    /* corrupted or unavailable storage: reseed */
  }
  return createSeedState();
}

let state: DemoState = typeof localStorage !== "undefined" ? load() : createSeedState();
const listeners = new Set<() => void>();
type Notice = { kind: "success" | "info" | "error"; title: string; body?: string };
const noticeListeners = new Set<(n: Notice) => void>();

function emit() {
  for (const l of listeners) l();
}
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* quota or private mode: state stays in memory */
  }
  channel?.postMessage("changed");
}
function set(updater: (s: DemoState) => DemoState) {
  state = updater(state);
  persist();
  emit();
}
function notice(n: Notice) {
  for (const l of noticeListeners) l(n);
}

channel?.addEventListener("message", () => {
  state = load();
  emit();
});

export const store = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  onNotice(l: (n: Notice) => void) {
    noticeListeners.add(l);
    return () => void noticeListeners.delete(l);
  },
};

// Subscribe to the whole (immutable) state and select during render: the snapshot
// is always a stable reference, so selectors may freely build new arrays.
const getSnapshot = () => state;
export function useStore<T>(selector: (s: DemoState) => T): T {
  return selector(useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot));
}

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const act = (poolId: string | null, text: string, kind: Activity["kind"]): Activity => ({ id: uid("a"), poolId, at: Date.now(), text, kind });
const fmt = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;

// ---------------- selectors ----------------
export const selectPool = (id: string) => (s: DemoState) => s.pools.find((p) => p.id === id);
export const poolQuotes = (s: DemoState, poolId: string) => s.quotes.filter((q) => q.poolId === poolId);
export function bestQuote(s: DemoState, poolId: string) {
  return rankQuotes(poolQuotes(s, poolId), s.makers)[0] ?? null;
}
export function currentTier(p: Pool) {
  const reached = p.tiers.filter((t) => p.units >= t.qty);
  const next = p.tiers.find((t) => p.units < t.qty) ?? null;
  return { current: reached[reached.length - 1] ?? null, next };
}
export function verifiedShare(p: Pool) {
  const v = p.verification;
  const total = v.otp + v.deposit + v.unverified + v.flagged;
  return total ? (v.otp + v.deposit) / total : 0;
}
export function awardedQuote(s: DemoState, p: Pool) {
  return p.awardedQuoteId ? s.quotes.find((q) => q.id === p.awardedQuoteId) ?? null : null;
}
export function isVerified(s: DemoState) {
  return s.you.verifiedVia !== null;
}

// ---------------- actions ----------------
let pendingOtp: { phone: string; code: string } | null = null;
const rivalTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const actions = {
  setRole(role: Role) {
    set((s) => ({ ...s, role }));
  },

  reset() {
    for (const t of rivalTimers.values()) clearTimeout(t);
    rivalTimers.clear();
    pendingOtp = null;
    set(() => createSeedState());
  },

  /** Demo SMS: the code is returned so the UI can show it as an on-screen "message". */
  sendOtp(phone: string) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    pendingOtp = { phone, code };
    return code;
  },

  verifyOtp(code: string) {
    if (!pendingOtp || code.trim() !== pendingOtp.code) return false;
    const phone = pendingOtp.phone;
    pendingOtp = null;
    set((s) => ({ ...s, you: { ...s.you, phone, verifiedVia: "otp" } }));
    return true;
  },

  payDeposit() {
    set((s) => ({ ...s, you: { ...s.you, verifiedVia: s.you.verifiedVia ?? "deposit", depositPaid: true } }));
  },

  postDemand(input: { text: string; budget: number; quantity: number; city: string }): Demand {
    const d: Demand = {
      id: uid("d"),
      poolId: null,
      author: state.you.name,
      text: input.text.trim(),
      budget: input.budget,
      quantity: input.quantity,
      city: input.city,
      createdAt: Date.now(),
      verification: state.you.verifiedVia ?? "unverified",
      attrs: extractAttributes(input.text, input.budget),
      mine: true,
    };
    set((s) => ({ ...s, demands: [d, ...s.demands] }));
    return d;
  },

  joinPool(poolId: string, demandId: string) {
    const s = state;
    if (!s.you.verifiedVia) throw new Error("Verify your phone or place the refundable commitment first.");
    if (s.memberships.some((m) => m.poolId === poolId)) throw new Error("You are already in this pool.");
    const d = s.demands.find((x) => x.id === demandId);
    const pool = s.pools.find((p) => p.id === poolId);
    if (!d || !pool) throw new Error("Pool or demand not found.");
    if (pool.status === "awarded" || pool.status === "delivered") throw new Error("This pool has closed.");
    const via = s.you.verifiedVia;
    set((st) => ({
      ...st,
      demands: st.demands.map((x) => (x.id === demandId ? { ...x, poolId, verification: via } : x)),
      memberships: [...st.memberships, { poolId, demandId, units: d.quantity, joinedAt: Date.now(), verifiedVia: via, paid: null }],
      pools: st.pools.map((p) => {
        if (p.id !== poolId) return p;
        const place = (d.city in PLACES ? d.city : "VIT Vellore") as PlaceName;
        const has = p.locations.some((l) => l.name === place);
        const units = p.units + d.quantity;
        const crossed = p.status === "pooling" && units >= p.targetQty;
        return {
          ...p,
          buyers: p.buyers + 1,
          units,
          status: crossed ? "bidding" : p.status,
          locations: has ? p.locations.map((l) => (l.name === place ? { ...l, buyers: l.buyers + 1 } : l)) : [...p.locations, { name: place, ...PLACES[place], buyers: 1 }],
          verification: { ...p.verification, [via]: p.verification[via] + 1 },
        };
      }),
      activity: [act(poolId, `${st.you.name.replace(" (you)", "")} joined with ${d.quantity} unit${d.quantity > 1 ? "s" : ""} from ${d.city}`, "join"), ...st.activity],
    }));
  },

  createPool(demandId: string): Pool {
    const d = state.demands.find((x) => x.id === demandId);
    if (!d) throw new Error("Demand not found.");
    const product = d.attrs.product ?? "custom product";
    const firstClause = d.text.split(/[,.;]/)[0].trim();
    const title = firstClause.length <= 56 ? firstClause : `${firstClause.slice(0, 56).replace(/\s+\S*$/, "")}…`;
    const place = (d.city in PLACES ? d.city : "VIT Vellore") as PlaceName;
    const p: Pool = {
      id: uid("pool"),
      title: title.charAt(0).toUpperCase() + title.slice(1),
      product,
      category: d.attrs.category,
      summary: `New pool started from your demand. AI extracted: ${[d.attrs.product, ...d.attrs.colours, ...d.attrs.materials, ...d.attrs.customisation].filter(Boolean).join(", ") || "no structured attributes yet"}.`,
      icon: "package",
      targetQty: 100,
      buyers: 0,
      units: 0,
      maxPrice: d.budget,
      deadline: Date.now() + 14 * 86_400_000,
      createdAt: Date.now(),
      status: "pooling",
      tiers: [
        { qty: 50, price: Math.round(d.budget * 0.97) },
        { qty: 100, price: Math.round(d.budget * 0.9) },
        { qty: 250, price: Math.round(d.budget * 0.84) },
      ],
      locations: [{ name: place, ...PLACES[place], buyers: 0 }],
      verification: { otp: 0, deposit: 0, unverified: 0, flagged: 0 },
      awardedQuoteId: null,
      awardedAt: null,
      paidUnits: 0,
      createdByYou: true,
    };
    set((s) => ({ ...s, pools: [p, ...s.pools], activity: [act(p.id, `New pool opened: ${p.title}`, "pool"), ...s.activity] }));
    actions.joinPool(p.id, demandId);
    return p;
  },

  /** Reverse auction: a manufacturer can only ever lower an existing bid. */
  submitQuote(poolId: string, price: number, deliveryDays: number, note: string) {
    const s = state;
    const pool = s.pools.find((p) => p.id === poolId);
    if (!pool) throw new Error("Pool not found.");
    if (pool.status === "awarded" || pool.status === "delivered") throw new Error("Bidding has closed for this pool.");
    if (!Number.isFinite(price) || price <= 0) throw new Error("Enter a valid price.");
    if (price > pool.maxPrice) throw new Error(`Price must be at or below the buyers' ceiling of ${fmt(pool.maxPrice)}.`);
    if (!Number.isInteger(deliveryDays) || deliveryDays < 3 || deliveryDays > 60) throw new Error("Delivery must be 3 to 60 days.");
    const existing = s.quotes.find((q) => q.poolId === poolId && q.makerId === s.youMakerId);
    if (existing && price >= existing.price) throw new Error(`Reverse auction: bid below your current ${fmt(existing.price)}.`);
    const now = Date.now();
    const q: Quote = existing
      ? { ...existing, price, deliveryDays, note: note || existing.note, history: [...existing.history, { price, at: now }] }
      : { id: uid("q"), poolId, makerId: s.youMakerId, price, deliveryDays, note, createdAt: now, history: [{ price, at: now }] };
    const you = s.makers.find((m) => m.id === s.youMakerId)!;
    set((st) => ({
      ...st,
      quotes: existing ? st.quotes.map((x) => (x.id === q.id ? q : x)) : [...st.quotes, q],
      activity: [act(poolId, existing ? `${you.name} bid down to ${fmt(price)}` : `${you.name} quoted ${fmt(price)}`, "quote"), ...st.activity],
    }));
    scheduleRival(poolId);
    return rankQuotes(poolQuotes(state, poolId), state.makers).find((r) => r.quote.id === q.id)!;
  },

  awardPool(poolId: string) {
    const pool = state.pools.find((p) => p.id === poolId);
    if (!pool) throw new Error("Pool not found.");
    const top = bestQuote(state, poolId);
    if (!top) throw new Error("No quotes to award yet.");
    if (pool.units < pool.targetQty) throw new Error("Target quantity not reached yet.");
    const t = rivalTimers.get(poolId);
    if (t) clearTimeout(t);
    set((s) => ({
      ...s,
      pools: s.pools.map((p) => (p.id === poolId ? { ...p, status: "awarded", awardedQuoteId: top.quote.id, awardedAt: Date.now() } : p)),
      activity: [act(poolId, `Auction closed. Awarded to ${top.maker.name} at ${fmt(top.quote.price)} per unit`, "award"), ...s.activity],
    }));
    return top;
  },

  pay(poolId: string) {
    const m = state.memberships.find((x) => x.poolId === poolId);
    const pool = state.pools.find((p) => p.id === poolId);
    if (!m || !pool) throw new Error("Membership not found.");
    const q = awardedQuote(state, pool);
    if (!q) throw new Error("No accepted quote yet. You pay nothing until a quote is accepted.");
    if (m.paid) return m.paid;
    const unitPrice = q.price;
    const commission = Math.round(unitPrice * COMMISSION_RATE * m.units * 100) / 100;
    const total = unitPrice * m.units + commission;
    const paid = { at: Date.now(), unitPrice, commission, total, ref: `DF-${Math.random().toString(36).slice(2, 8).toUpperCase()}` };
    set((s) => ({
      ...s,
      memberships: s.memberships.map((x) => (x.poolId === poolId ? { ...x, paid } : x)),
      pools: s.pools.map((p) => (p.id === poolId ? { ...p, paidUnits: p.paidUnits + m.units } : p)),
      activity: [act(poolId, `Payment received: ${fmt(total)} (incl. ${fmt(commission)} platform fee)`, "pay"), ...s.activity],
    }));
    return paid;
  },
};

/** Simulated rival: if you take #1, the best-placed rival with headroom counters once, a few seconds later. */
function scheduleRival(poolId: string) {
  const prev = rivalTimers.get(poolId);
  if (prev) clearTimeout(prev);
  rivalTimers.set(
    poolId,
    setTimeout(() => {
      rivalTimers.delete(poolId);
      const s = state;
      const pool = s.pools.find((p) => p.id === poolId);
      if (!pool || pool.status === "awarded" || pool.status === "delivered") return;
      const ranked = rankQuotes(poolQuotes(s, poolId), s.makers);
      if (ranked[0]?.maker.id !== s.youMakerId) return;
      // Each rival works out the highest price that would retake #1 (given its own
      // rating and delivery time) and counters only if that is above its hidden floor.
      const all = poolQuotes(s, poolId);
      const rival = ranked
        .slice(1)
        .map((r) => {
          const floor = r.maker.floors?.[poolId];
          if (floor === undefined || r.quote.price <= floor) return null;
          const { price: _p, ...rest } = r.quote;
          void _p;
          const win = priceToWin(rest, all.filter((q) => q.id !== r.quote.id), s.makers, r.quote.price - 1);
          return win !== null && win >= floor ? { r, newPrice: win } : null;
        })
        .filter((x): x is { r: (typeof ranked)[number]; newPrice: number } => x !== null)
        .sort((a, b) => b.newPrice - a.newPrice)[0];
      if (!rival) return;
      const newPrice = rival.newPrice;
      set((st) => ({
        ...st,
        quotes: st.quotes.map((q) => (q.id === rival.r.quote.id ? { ...q, price: newPrice, history: [...q.history, { price: newPrice, at: Date.now() }] } : q)),
        activity: [act(poolId, `${rival.r.maker.name} bid down to ${fmt(newPrice)}`, "quote"), ...st.activity],
      }));
      const after = rankQuotes(poolQuotes(state, poolId), state.makers);
      notice({
        kind: "info",
        title: `${rival.r.maker.name} countered at ${fmt(newPrice)}`,
        body: after[0].maker.id === s.youMakerId ? "You are still ranked #1 on overall score." : `You are now ranked #${after.find((r) => r.maker.id === s.youMakerId)?.rank}. Bid lower or offer faster delivery.`,
      });
    }, 4000),
  );
}
