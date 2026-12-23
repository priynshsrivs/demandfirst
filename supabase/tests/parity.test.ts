// The offline demo (TypeScript) and the server (SQL) must agree on every rule.
import { afterAll, beforeAll, expect, it } from "vitest";
import { rankQuotes, winningQuote } from "../../src/data/ranking.ts";
import * as rules from "../../src/data/rules.ts";
import { createSeedState, RIVAL_FLOORS } from "../../src/data/seed.ts";
import type { AppState } from "../../src/data/types.ts";
import { formatINR } from "../../src/lib/utils.ts";
import { allIn, maxBid } from "../../src/data/pricing.ts";
import { aMinuteLater, startServer, type Body, type Server } from "./server.ts";

const HOODIE = "vit-hoodie";
let s: Server;
beforeAll(async () => {
  s = await startServer();
});
afterAll(() => s.close());

/** Drop ids and clocks, which are allowed to differ. */
const plain = (x: AppState, now: number) => ({
  pools: x.pools.map(({ openedAt, closesAt, award, createdByYou: _, ...p }) => ({
    ...p,
    opens: Math.round((openedAt - now) / 60_000),
    closes: Math.round((closesAt - now) / 60_000),
    award: award && { ...award, at: 0 },
  })),
  makers: [...x.makers].sort((a, b) => a.id.localeCompare(b.id)),
  quotes: x.quotes
    .map(({ at: _, history, ...q }) => ({ ...q, history: history.map((h) => h.price) }))
    .sort((a, b) => a.id.localeCompare(b.id)),
  activity: x.activity.map((a) => a.text),
});

it("starts from the same data", async () => {
  const u = await s.person(),
    { state } = (await s.open(u)).body;
  expect(plain(state, state.seededAt)).toEqual(plain(createSeedState(state.seededAt), state.seededAt));
  expect(state.makerId).toBe(createSeedState().makerId);
});

it("writes money the same way", async () => {
  for (const n of [0, 5, 49, 610, 999, 1000, 12345, 305000, 21700000, 640.5, 682.5, 1281.05])
    expect((await s.db.query<{ t: string }>("select app.inr($1::numeric) as t", [n])).rows[0].t).toBe(formatINR(n));
  for (const p of [1, 7, 199, 610, 611, 650, 761, 762, 2285])
    expect(Number((await s.db.query<{ t: string }>("select app.all_in($1) as t", [p])).rows[0].t)).toBe(allIn(p));
  for (const c of [100, 260, 349, 450, 800, 801, 2400])
    expect((await s.db.query<{ t: number }>("select $1::integer * 100 / 105 as t", [c])).rows[0].t).toBe(maxBid(c));
});

it("ranks, picks winners and answers bids identically over random auctions", async () => {
  // A small fixed-seed generator, so a failure can be repeated.
  let seed = 20261223;
  const rnd = (lo: number, hi: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return lo + (seed % (hi - lo + 1));
  };
  const u = await s.person(),
    ws = (await s.open(u)).body.state.live.id;
  for (let round = 0; round < 25; round++) {
    const pool = ["vit-hoodie", "campus-bottles", "bulk-notebooks"][round % 3],
      price = { "vit-hoodie": rnd(560, 740), "campus-bottles": rnd(330, 420), "bulk-notebooks": rnd(180, 245) }[pool]!,
      days = rnd(6, 18);
    await s.db.query("update app.rate_limits set hits = 0");
    await s.act(u, ws, "reset");
    const before = (await s.act(u, ws, "submit_quote", { poolId: pool, price, days })).body as Body;
    const local = rules.submitQuote(createSeedState(before.state.seededAt), pool, before.state.makerId, {
      price,
      days,
    });
    const order = (x: AppState) =>
      rankQuotes(
        x.quotes.filter((q) => q.poolId === pool),
        x.makers,
      ).map((r) => `${r.maker.id}@${r.quote.price}`);
    const sql = (
      await s.db.query<{ maker_id: string; price: number }>(
        "select maker_id, price from app.ranked($1, $2) order by place",
        [ws, pool],
      )
    ).rows.map((r) => `${r.maker_id}@${r.price}`);
    expect(sql, `round ${round}: ${pool} ${price} in ${days}`).toEqual(order(local));
    // the simulated rival
    await s.db.exec(aMinuteLater);
    const answer = (await s.act(u, ws, "rival", { poolId: pool })).body.result as {
        maker: string;
        price: number;
      } | null,
      expected = rules.rivalAnswer(local, pool, RIVAL_FLOORS);
    expect(answer && [answer.maker, answer.price], `round ${round} rival`).toEqual(
      expected && [expected.maker, expected.price],
    );
    if (pool !== HOODIE) continue;
    const final = expected?.state ?? local,
      p = final.pools.find((x) => x.id === pool)!,
      win = winningQuote(
        p,
        final.quotes.filter((q) => q.poolId === pool),
        final.makers,
      )!;
    const done = (await s.act(u, ws, "award", { poolId: pool })).body.state.pools.find((x) => x.id === pool)!;
    expect([done.award!.price, done.award!.units], `round ${round} award`).toEqual([
      win.quote.price,
      rules.award(final, pool).pools.find((x) => x.id === pool)!.award!.units,
    ]);
  }
});

it("counts joins the same way", async () => {
  const u = await s.person(),
    ws = (await s.open(u)).body.state.live.id;
  let local = rules.verify(createSeedState(), "deposit", null);
  await s.act(u, ws, "pay_deposit");
  for (const [poolId, limit, qty, place] of [
    ["vit-hoodie", 700, 2, "VIT Bhopal"],
    ["campus-bottles", 900, 3, "Delhi"],
    ["lab-keyboards", 700, 1, "Pune"],
  ] as const) {
    const r = rules.postDemand(local, { text: "one of these please", limit, qty, place });
    local = rules.join(r.state, poolId, r.demand.id);
    const d = (
      await s.act(u, ws, "post_demand", {
        requestId: crypto.randomUUID(),
        text: "one of these please",
        limit,
        qty,
        place,
      })
    ).body.result!.demandId;
    await s.act(u, ws, "join", { poolId, demandId: d });
  }
  const { state } = (await s.read(u, ws)).body;
  expect(plain(state, state.seededAt).pools).toEqual(
    plain(
      {
        ...local,
        pools: local.pools.map((p) => ({
          ...p,
          openedAt: p.openedAt - local.seededAt + state.seededAt,
          closesAt: p.closesAt - local.seededAt + state.seededAt,
        })),
      },
      state.seededAt,
    ).pools,
  );
  expect(state.memberships.map((m) => m.standing)).toEqual(local.memberships.map((m) => m.standing));
});
