import { describe, expect, it } from "vitest";
import corpus from "./corpus.json";
import counts from "./pool-counts.json";
import { CATALOG, GUIDE_FLOOR, guidePrice } from "./catalog";
import { allIn, depth, feeOn, maxBid, unitsAt, unitsOf } from "./pricing";
import { rankQuotes } from "./ranking";
import { judge } from "./risk";
import * as rules from "./rules";
import { createSeedState, RIVAL_FLOORS, YOUR_MAKER } from "./seed";
import type { AppState } from "./types";

const HOODIE = "vit-hoodie";
const NOW = 1_800_000_000_000;
const seed = () => createSeedState(NOW);
const hoodie = (s: AppState) => rules.poolOf(s, HOODIE);
const demand = (s: AppState, over: Partial<{ text: string; limit: number; qty: number }> = {}) =>
  rules.postDemand(s, { text: "Navy VIT hoodie, size L", limit: 800, qty: 1, place: "VIT Vellore", ...over }, NOW);
const joined = (limit = 800, via: "otp" | null = "otp") => {
  const v = via ? rules.verify(seed(), via, "10", NOW) : seed();
  const d = demand(v, { limit });
  return rules.join(d.state, HOODIE, d.demand.id, NOW);
};

describe("the hoodie story", () => {
  it("has exactly 500 verified buyers, with excluded sign-ups counted apart", () => {
    const p = hoodie(seed());
    expect([unitsOf(p), p.buyers, p.target, p.ceiling]).toEqual([500, 500, 400, 800]);
    expect(p.excluded).toEqual({ unverified: 12, flagged: 5 });
    expect(Object.values(p.places).reduce((a, b) => a + b, 0)).toBe(500);
    expect(p.via.otp + p.via.deposit).toBe(500);
  });
  it("is won by ₹610, which costs a buyer ₹640.50", () => {
    const s = seed(),
      p = hoodie(s);
    expect(rankQuotes(rules.quotesOf(s, HOODIE), s.makers).map((r) => r.quote.price)).toEqual([610, 650, 720]);
    expect([feeOn(610), allIn(610)]).toEqual([30.5, 640.5]);
    expect([720, 650, 610].map((x) => unitsAt(p, x))).toEqual([200, 440, 500]);
    const done = hoodie(rules.award(s, HOODIE, NOW));
    expect(done.award).toMatchObject({ price: 610, units: 500 });
    expect(feeOn(610) * done.award!.units).toBe(15_250);
  });
});

describe("counts", () => {
  it("are recomputed from the corpus rows, not typed in", () => {
    counts.forEach((c, k) => {
      const rows = (corpus.rows as [number, string, number, number, number, number][]).filter((r) => r[0] === k);
      const standing = judge(
        rows.map((r) => ({ phone: r[4], limit: r[2], verified: r[5] !== 2 })),
        GUIDE_FLOOR[c.id],
      );
      const n = (x: string) => standing.filter((s) => s === x).length;
      expect(c).toMatchObject({
        verified: n("verified"),
        unverified: n("unverified"),
        flagged: { repeatedPhone: n("repeated-phone"), limitTooLow: n("limit-too-low") },
      });
      expect(c.limits.reduce((s, [, u]) => s + u, 0)).toBe(c.verified);
    });
  });
  it("ignore an unverified sign-up until it is verified", () => {
    const s = joined(800, null);
    expect([unitsOf(hoodie(s)), hoodie(s).buyers, hoodie(s).excluded.unverified]).toEqual([500, 500, 13]);
    const v = rules.verify(s, "otp", "42", NOW);
    expect([unitsOf(hoodie(v)), hoodie(v).buyers, hoodie(v).excluded.unverified]).toEqual([501, 501, 12]);
  });
  it("never include a limit under half of the guide price", () => {
    const s = joined(200);
    expect([unitsOf(hoodie(s)), hoodie(s).excluded.flagged]).toEqual([500, 6]);
    expect(s.memberships[0].standing).toBe("limit-too-low");
  });
  it("refuse a second membership in the same pool", () => {
    const s = joined(),
      again = demand(s);
    expect(() => rules.join(again.state, HOODIE, again.demand.id, NOW)).toThrow(/already in this pool/);
  });
});

describe("bids", () => {
  const bid = (s: AppState, price: number, days = 14, pool = HOODIE) =>
    rules.submitQuote(s, pool, YOUR_MAKER, { price, days }, NOW);
  it("stay under the ceiling once the fee is added", () => {
    expect(maxBid(800)).toBe(761);
    expect(allIn(761)).toBeLessThanOrEqual(800);
    expect(() => bid(seed(), 762)).toThrow(/ceiling is ₹800/);
    expect(rules.quotesOf(bid(seed(), 761), HOODIE)).toHaveLength(4);
  });
  it("only go down, and never get slower", () => {
    const s = bid(seed(), 640, 14);
    expect(() => bid(s, 640)).toThrow(/only go down/);
    expect(() => bid(s, 700)).toThrow(/only go down/);
    expect(() => bid(s, 630, 20)).toThrow(/slower/);
    expect(
      rules
        .quotesOf(bid(s, 630, 13), HOODIE)
        .at(-1)!
        .history.map((h) => h.price),
    ).toEqual([640, 630]);
  });
  it("reject nonsense", () => {
    for (const p of [0, -5, 600.5, NaN, Infinity]) expect(() => bid(seed(), p)).toThrow();
    for (const d of [0, 2, 61, 7.5]) expect(() => bid(seed(), 600, d)).toThrow(/3 to 60/);
  });
  it("close with the pool", () => {
    const late = seed();
    late.pools = late.pools.map((p) => ({ ...p, closesAt: NOW - 1 }));
    expect(() => bid(late, 600)).toThrow(/closed/);
    expect(() => bid(rules.award(seed(), HOODIE, NOW), 600)).toThrow(/closed/);
  });
  it("draw one answer from the simulated rival, never below its floor", () => {
    // ₹643 in 12 days takes the lead, and Tiruppur can win it back above its floor of ₹598.
    const r = rules.rivalAnswer(bid(seed(), 643, 12), HOODIE, RIVAL_FLOORS, NOW)!;
    expect(r).toMatchObject({ maker: "Tiruppur Knit Co.", price: 609 });
    expect(rules.rankedOf(r.state, HOODIE)[0].maker.id).toBe("m-tiruppur");
    // At ₹600 in 12 days it would have to go below the floor, so it stays out.
    expect(rules.rivalAnswer(bid(seed(), 600, 12), HOODIE, RIVAL_FLOORS, NOW)).toBeNull();
    expect(rules.rivalAnswer(seed(), HOODIE, RIVAL_FLOORS, NOW)).toBeNull();
  });
});

describe("award and payment", () => {
  it("needs the target, and a price that enough buyers accept", () => {
    expect(() => rules.award(seed(), "campus-bottles", NOW)).toThrow(/412 verified bottles\. It needs 600/);
    expect(() => rules.award(seed(), "lab-keyboards", NOW)).toThrow(/no bids/);
    const dear = seed();
    dear.quotes = dear.quotes.filter((q) => q.price === 720 || q.poolId !== HOODIE);
    expect(() => rules.award(dear, HOODIE, NOW)).toThrow(/No bid is low enough for 400 buyers/);
  });
  it("happens once", () => {
    const s = rules.award(seed(), HOODIE, NOW);
    expect(() => rules.award(s, HOODIE, NOW)).toThrow(/already awarded/);
  });
  it("charges ₹640.50 once, however often it is asked", () => {
    const s = rules.award(joined(800), HOODIE, NOW),
      a = rules.pay(s, HOODIE, NOW),
      b = rules.pay(a.state, HOODIE, NOW + 5);
    expect(a.receipt).toMatchObject({ goods: 610, fee: 30.5, total: 640.5 });
    expect(b.receipt).toBe(a.receipt);
    expect(hoodie(b.state).paidUnits).toBe(1);
  });
  it("releases a buyer whose limit is below the final price", () => {
    const s = rules.award(joined(600), HOODIE, NOW);
    expect(rules.dues(s, s.memberships[0]).state).toBe("released");
    expect(() => rules.pay(s, HOODIE, NOW)).toThrow(/You owe nothing/);
    expect(hoodie(s).award!.units).toBe(500);
  });
  it("takes no money before an award", () => expect(() => rules.pay(joined(), HOODIE, NOW)).toThrow(/nothing is due/));
});

describe("price guide and depth", () => {
  it("matches the hoodie price at 500 units", () => {
    const g = CATALOG[0].guide;
    expect(g.at.map((q) => guidePrice(g, q))).toEqual([790, 655, 621, 610, 595]);
  });
  it("accumulates from the highest limit down", () =>
    expect(depth(hoodie(seed())).map((d) => d.total)).toEqual([170, 200, 320, 340, 440, 460, 500]));
});

it("a new pool starts from one demand, with no invented guide price", () => {
  const v = rules.verify(seed(), "deposit", null, NOW),
    d = demand(v, { text: "Canvas tote bag with club print, zip on top", limit: 300, qty: 2 });
  const { pool } = rules.createPool(d.state, d.demand.id, NOW);
  expect(pool).toMatchObject({
    title: "Canvas tote bag with club print",
    ceiling: 300,
    guide: null,
    buyers: 1,
    limits: [[300, 2]],
    status: "pooling",
  });
});
