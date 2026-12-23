// Attacks the shared server as each role. The same checks run against the live
// project with `npm run test:live`.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { aMinuteLater, startServer, type Answer, type Server } from "./server.ts";

const HOODIE = "vit-hoodie";
let s: Server, ws: string, host: string, asha: string, ravi: string, mill: string, outsider: string;
const refused = (a: Answer, status: number, message: RegExp) => {
  expect(a.body.message, JSON.stringify(a.body).slice(0, 300)).toMatch(message);
  expect(a.status).toBe(status);
  expect(a.body.state).toBeUndefined();
};
const ok = (a: Answer) => {
  expect(a.body.message).toBeUndefined();
  expect(a.status).toBe(200);
  return a.body;
};
const pool = (a: Answer | { body: Answer["body"] }, id = HOODIE) => a.body.state.pools.find((p) => p.id === id)!;
const units = (p: { limits: [number, number][] }) => p.limits.reduce((n, [, u]) => n + u, 0);
const uuid = () => crypto.randomUUID();
const values = (v: unknown): unknown[] => (v && typeof v === "object" ? Object.values(v).flatMap(values) : [v]);
/** Which of these private things this person receives. Whole values: a search in the raw text would also hit times and random ids that happen to hold the same digits. */
const sees = async (who: string, ...secrets: (string | number)[]) => {
  const all = values(ok(await s.read(who, ws)));
  return secrets.filter((x) => all.some((v) => (typeof x === "number" ? v === x : String(v).includes(x))));
};
const demand = async (who: string, over: object = {}) =>
  ok(
    await s.act(who, ws, "post_demand", {
      requestId: uuid(),
      text: "Navy hoodie, size L",
      limit: 800,
      qty: 1,
      place: "VIT Vellore",
      ...over,
    }),
  ).result!.demandId as string;
const confirm = async (who: string, phone: string) => {
  const { code } = ok(await s.act(who, ws, "send_code", { phone })).result as { code: string };
  return s.act(who, ws, "confirm_code", { code });
};

beforeAll(async () => {
  s = await startServer();
});
afterAll(() => s.close());
beforeEach(async () => {
  [host, asha, ravi, mill, outsider] = await Promise.all([1, 2, 3, 4, 5].map(() => s.person()));
  const { live } = ok(await s.open(host)).state;
  ws = live.id;
  ok(await s.enter(asha, live.codes!.buyer));
  ok(await s.enter(ravi, live.codes!.buyer));
  ok(await s.enter(mill, live.codes!.maker));
});

describe("someone who is not signed in, or not in the workspace", () => {
  it("cannot call anything without signing in", async () => {
    for (const f of [
      () => s.open(null),
      () => s.read(null, ws),
      () => s.act(null, ws, "award", { poolId: HOODIE }),
      () => s.enter(null, "AAAA2222"),
    ])
      await expect(f()).rejects.toThrow(/permission denied/);
  });
  it("gets a guest account with nothing personal in it, but not endlessly", async () => {
    const { body } = await s.guest();
    const row = (
      await s.db.query<Record<string, unknown>>(
        "select * from auth.users where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)",
        [body.email, body.password],
      )
    ).rows[0];
    expect(row).toMatchObject({ role: "authenticated", aud: "authenticated", raw_user_meta_data: {} });
    await s.db.query("update app.rate_limits set hits = 199 where bucket like 'guest:%'");
    expect((await s.guest()).body.email).toMatch(/@guest\.demandfirst\.invalid$/); // number 200 from this network
    const last = await s.guest();
    expect([last.status, last.body.message]).toEqual([429, expect.stringMatching(/from this network.*mobile data/)]);
    await s.db.query("delete from app.rate_limits where bucket like 'guest:%'");
    await s.db.query("update app.rate_limits set hits = 600 where bucket = 'guests'");
    const full = await s.guest();
    expect([full.status, full.body.message]).toEqual([
      429,
      "Too many people joined in the last hour. Try again later.",
    ]);
    await s.db.query("delete from app.rate_limits");
  });
  it("can fill every seat of a session from one network", async () => {
    const room = await s.open(await s.person());
    for (let i = 1; i < 80; i++) {
      expect((await s.guest()).status).toBe(200);
      const { status, body } = await s.enter(await s.person(), room.body.state.live.codes!.buyer);
      expect([i, status, body.state?.live.people]).toEqual([i, 200, i + 1]);
    }
    refused(await s.enter(await s.person(), room.body.state.live.codes!.buyer), 409, /full/i);
    await s.db.query("delete from app.rate_limits");
  });
  it("cannot register an account of their own, so no email address is ever stored", async () => {
    const signUp = s.db.transaction(async (tx) => {
      await tx.exec("set local role supabase_auth_admin");
      await tx.query("insert into auth.users (email) values ('someone@example.com')");
    });
    await expect(signUp).rejects.toThrow(/Sign-ups are closed/);
    expect(
      (await s.db.query("select 1 from auth.users where email not like 'guest-%@guest.demandfirst.invalid'")).rows,
    ).toEqual([]);
  });
  it("cannot read or change a workspace they were not invited to", async () => {
    refused(await s.read(outsider, ws), 403, /not part of it/);
    for (const action of ["award", "reset", "submit_quote", "join", "post_demand"])
      refused(await s.act(outsider, ws, action, { poolId: HOODIE, price: 500, days: 10 }), 403, /not part of it/);
  });
  it("cannot guess a join code forever", async () => {
    for (let i = 0; i < 12; i++) refused(await s.enter(outsider, `AAAA22${String(i + 22)}`), 404, /does not match/);
    refused(await s.enter(outsider, "AAAA2299"), 429, /Too many codes/);
  });
  it("cannot use a workspace after it expires", async () => {
    await s.db.query("update app.workspaces set expires_at = now() - interval '1 second' where id = $1", [ws]);
    refused(await s.read(host, ws), 403, /has ended/);
    refused(await s.act(host, ws, "award", { poolId: HOODIE }), 403, /has ended/);
  });
});

describe("a buyer", () => {
  it("cannot read another buyer's demand, limit or phone, through the API or the tables", async () => {
    await demand(ravi, { text: "secret: hoodie for my sister", limit: 777 });
    ok(await confirm(ravi, "9876543210"));
    expect(await sees(ravi, "for my sister", 777, "9876543210")).toEqual(["for my sister", 777]); // his own words and limit, and never the full number
    expect(ok(await s.read(ravi, ws)).state.you).toEqual({ via: "otp", phoneEnd: "10" });
    for (const other of [asha, mill, host]) expect(await sees(other, "for my sister", 777, "9876543210")).toEqual([]);
    expect(ok(await s.read(asha, ws)).state.you).toEqual({ via: null, phoneEnd: null });
    expect(await s.as(asha, "select * from app.demands where user_id <> $1", [asha])).toEqual([]);
    expect(await s.as(asha, "select * from app.memberships where user_id <> $1", [asha])).toEqual([]);
    expect(await s.as(asha, "select user_id, phone_end from app.seats where user_id <> $1", [asha])).toEqual([]);
    await expect(s.as(asha, "select phone_hash from app.seats")).rejects.toThrow(/permission denied/);
    for (const t of ["workspaces", "phone_codes", "rate_limits", "secrets", "seed"])
      await expect(s.as(asha, `select * from app.${t}`), t).rejects.toThrow(/permission denied/);
  });
  it("cannot use someone else's demand", async () => {
    const id = await demand(ravi);
    refused(await s.act(asha, ws, "join", { poolId: HOODIE, demandId: id }), 404, /Write your demand first/);
    refused(await s.act(asha, ws, "create_pool", { demandId: id }), 404, /Write your demand first/);
  });
  it("cannot accept a bid, reset the workspace, place a bid or see the join codes", async () => {
    refused(await s.act(asha, ws, "award", { poolId: HOODIE }), 403, /Only the host/);
    refused(await s.act(asha, ws, "reset"), 403, /Only the host/);
    refused(await s.act(asha, ws, "submit_quote", { poolId: HOODIE, price: 100, days: 5 }), 403, /Only manufacturers/);
    expect(ok(await s.read(asha, ws)).state.live.codes).toBeNull();
    expect(pool({ body: ok(await s.read(asha, ws)) as Answer["body"] }).award).toBeNull();
  });
  it("cannot claim a role in the request", async () => {
    refused(await s.act(asha, ws, "award", { poolId: HOODIE, role: "admin", is_admin: true }), 422, /may not/);
    refused(await s.act(asha, ws, "award", { poolId: HOODIE }), 403, /Only the host/);
  });
  it("counts once per pool, even when requests race or repeat", async () => {
    ok(await confirm(asha, "9876543210"));
    const id = await demand(asha),
      args = { poolId: HOODIE, demandId: id };
    const [a, b] = await Promise.all([s.act(asha, ws, "join", args), s.act(asha, ws, "join", args)]);
    ok(a);
    ok(b);
    expect(units(pool({ body: ok(await s.read(asha, ws)) as Answer["body"] }))).toBe(501);
    refused(
      await s.act(asha, ws, "join", { poolId: HOODIE, demandId: await demand(asha) }),
      409,
      /already in this pool/,
    );
  });
  it("cannot count twice with one phone on two accounts", async () => {
    for (const who of [asha, ravi]) {
      ok(await confirm(who, "+91 98765 43210"));
      ok(await s.act(who, ws, "join", { poolId: HOODIE, demandId: await demand(who) }));
    }
    const r = ok(await s.read(ravi, ws));
    expect(r.state.memberships[0].standing).toBe("repeated-phone");
    expect(units(pool({ body: r }))).toBe(501);
    expect(pool({ body: r }).excluded.flagged).toBe(6);
  });
  it("is listed but not counted until confirmed", async () => {
    let r = ok(await s.act(asha, ws, "join", { poolId: HOODIE, demandId: await demand(asha) }));
    expect([units(pool({ body: r })), pool({ body: r }).excluded.unverified]).toEqual([500, 13]);
    r = ok(await confirm(asha, "9876543210"));
    expect([units(pool({ body: r })), pool({ body: r }).excluded.unverified]).toEqual([501, 12]);
  });
  it("cannot guess the text message code", async () => {
    ok(await s.act(asha, ws, "send_code", { phone: "9876543210" }));
    for (let i = 0; i < 5; i++)
      refused(await s.act(asha, ws, "confirm_code", { code: "abcdef" }), 422, /does not match/);
    refused(await s.act(asha, ws, "confirm_code", { code: "abcdef" }), 422, /Too many tries/);
    refused(await s.act(asha, ws, "confirm_code", { code: "abcdef" }), 422, /expired/);
  });
  it("cannot change what they pay", async () => {
    ok(await confirm(asha, "9876543210"));
    ok(await s.act(asha, ws, "join", { poolId: HOODIE, demandId: await demand(asha, { qty: 2 }) }));
    refused(await s.act(asha, ws, "pay", { poolId: HOODIE }), 409, /nothing is due/);
    ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    for (const trick of [{ total: 1 }, { price: 1 }, { unitPrice: 1, fee: 0 }, { qty: 1 }])
      refused(await s.act(asha, ws, "pay", { poolId: HOODIE, ...trick }), 422, /may not/);
    expect(pool({ body: ok(await s.read(asha, ws)) as Answer["body"] }).paidUnits).toBe(0);
    const paid = ok(await s.act(asha, ws, "pay", { poolId: HOODIE })).result!;
    expect(paid).toMatchObject({ unitPrice: 610, qty: 2, goods: 1220, fee: 61, total: 1281 });
    expect(ok(await s.act(asha, ws, "pay", { poolId: HOODIE })).result).toEqual(paid); // repeating it does not pay twice
    expect(pool({ body: ok(await s.read(asha, ws)) as Answer["body"] }).paidUnits).toBe(2);
  });
  it("owes nothing when the price is above their limit, or when not counted", async () => {
    ok(await confirm(asha, "9876543210"));
    ok(await s.act(asha, ws, "join", { poolId: HOODIE, demandId: await demand(asha, { limit: 640 }) }));
    ok(await s.act(ravi, ws, "join", { poolId: HOODIE, demandId: await demand(ravi) }));
    ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    refused(await s.act(asha, ws, "pay", { poolId: HOODIE }), 409, /above your limit/);
    refused(await s.act(ravi, ws, "pay", { poolId: HOODIE }), 409, /never verified/);
  });
});

describe("a manufacturer", () => {
  const bid = (price: unknown, days: unknown = 12, poolId = HOODIE, over: object = {}) =>
    s.act(mill, ws, "submit_quote", { poolId, price, days, ...over });
  it("cannot raise a bid, slow it down, or go over the ceiling", async () => {
    refused(await bid(762), 422, /₹762 becomes ₹800\.10\. The ceiling is ₹800, so bid ₹761 or less/);
    ok(await bid(700));
    refused(await bid(701), 409, /only go down\. Your current bid is ₹700/);
    refused(await bid(690, 13), 409, /cannot be slower/);
    const same = ok(await bid(700)); // a repeated request changes nothing
    expect(same.state.quotes.find((q) => q.price === 700)!.history).toHaveLength(1);
  });
  it("cannot send nonsense", async () => {
    for (const p of [0, -5, 600.5, "600", null, 1e12, { a: 1 }]) refused(await bid(p), 422, /whole rupees/);
    for (const d of [2, 61, 7.5, "x"]) refused(await bid(600, d), 422, /3 to 60 days/);
    refused(await s.act(mill, ws, "drop table app.pools; --", {}), 404, /Unknown action/);
    refused(
      await s.act(mill, ws, "submit_quote", { poolId: "x' or '1'='1", price: 600, days: 10 }),
      404,
      /no longer exists/,
    );
    refused(await s.act(mill, ws, "submit_quote", { note: "x".repeat(9000) }), 422, /not valid/);
  });
  it("cannot bid after closing, or after a bid is accepted", async () => {
    ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    refused(await bid(500), 409, /Bidding has closed/);
    await s.db.query(
      "update app.pools set closes_at = now() - interval '1 minute' where workspace_id = $1 and id = 'campus-bottles'",
      [ws],
    );
    refused(await bid(300, 10, "campus-bottles"), 409, /Bidding has closed/);
  });
  it("cannot accept their own bid, or bid as another manufacturer", async () => {
    refused(await s.act(mill, ws, "award", { poolId: HOODIE }), 403, /Only the host/);
    refused(await bid(500, 10, HOODIE, { makerId: "m-tiruppur" }), 422, /may not/);
    const r = ok(await bid(500, 10));
    expect(r.state.quotes.find((q) => q.price === 500)!.makerId).toMatch(/^m-guest/);
    expect(r.state.quotes.find((q) => q.id === "q-tiruppur")!.price).toBe(610);
  });
  it("sees totals only, never who the buyers are", async () => {
    await demand(asha, { text: "hoodie for asha only", limit: 789 });
    const r = ok(await s.read(mill, ws));
    expect(r.state.demands).toEqual([]);
    expect(r.state.memberships).toEqual([]);
    expect(await sees(asha, "asha only", 789)).toEqual(["asha only", 789]);
    expect(await sees(mill, "asha only", 789)).toEqual([]);
    for (const t of ["demands", "memberships"]) expect(await s.as(mill, `select * from app.${t}`)).toEqual([]);
    refused(
      await s.act(mill, ws, "post_demand", {
        requestId: uuid(),
        text: "fake demand",
        limit: 800,
        qty: 5,
        place: "VIT Vellore",
      }),
      403,
      /joined as a manufacturer/,
    );
  });
  it("is answered by a simulated rival, but never below the rival's floor", async () => {
    ok(await bid(643, 12));
    expect(ok(await s.act(mill, ws, "rival", { poolId: HOODIE })).result).toBeNull(); // too soon
    await s.db.exec(aMinuteLater);
    expect(ok(await s.act(mill, ws, "rival", { poolId: HOODIE })).result).toEqual({
      maker: "Tiruppur Knit Co.",
      price: 609,
    });
    expect(ok(await s.act(mill, ws, "rival", { poolId: HOODIE })).result).toBeNull(); // the rival leads now
  });
});

describe("the host", () => {
  it("can only accept a bid that enough buyers would still pay for", async () => {
    refused(await s.act(host, ws, "award", { poolId: "campus-bottles" }), 409, /412 verified bottles\. It needs 600/);
    refused(await s.act(host, ws, "award", { poolId: "lab-keyboards" }), 409, /no bids/);
    refused(await s.act(host, ws, "award", { poolId: HOODIE, price: 1, quoteId: "q-ludhiana" }), 422, /may not/);
    const r = ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    expect(pool({ body: r }).award).toMatchObject({ quoteId: "q-tiruppur", price: 610, units: 500 });
    const again = ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    expect(pool({ body: again }).award).toEqual(pool({ body: r }).award);
  });
  it("cannot read a buyer's personal rows either", async () => {
    await demand(asha, { text: "hoodie for asha only" });
    expect(await sees(host, "asha only")).toEqual([]);
  });
  it("resets only their own workspace", async () => {
    const other = await s.person(),
      w2 = ok(await s.open(other)).state.live.id;
    ok(await s.act(other, w2, "award", { poolId: HOODIE }));
    ok(await s.act(host, ws, "award", { poolId: HOODIE }));
    refused(await s.act(host, w2, "reset"), 403, /not part of it/);
    const mine = ok(await s.act(host, ws, "reset"));
    expect(pool({ body: mine }).award).toBeNull();
    expect(mine.state.live.people).toBe(4);
    expect(pool({ body: ok(await s.read(other, w2)) as Answer["body"] }).award).not.toBeNull();
  });
});

describe("everyone", () => {
  it("has scripts stored as plain text, and hidden characters removed", async () => {
    const text = "<img src=x onerror=alert(1)> hoodie\u202e\n\tXL";
    const id = await demand(asha, { text });
    const r = ok(await s.act(asha, ws, "create_pool", { demandId: id, product: "<b>" }));
    const p = r.state.pools.at(-1)!;
    expect(p.title).toBe("<img src=x onerror=alert(1)> hoodie XL");
    expect(p.product).toBe("other");
    await expect(demand(asha, { text: "null byte \u0000 hoodie" })).rejects.toThrow(/unsupported Unicode/);
  });
  it("is slowed down", async () => {
    let last!: Answer;
    for (let i = 0; i < 61; i++) last = await s.act(asha, ws, "award", { poolId: HOODIE });
    refused(last, 429, /Too many requests/);
    ok(await s.act(ravi, ws, "pay_deposit")); // only the noisy person is
  });
  it("cannot write to any table, and every table has row level security", async () => {
    const tables = (
      await s.db.query<{ t: string; rls: boolean }>(
        "select c.relname as t, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind in ('r', 'p')",
      )
    ).rows;
    expect(tables.length).toBe(12);
    expect(tables.filter((t) => !t.rls)).toEqual([]);
    const can = (
      await s.db.query(
        "select r, c.relname, p from pg_class c join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p where n.nspname = 'app' and c.relkind = 'r' and has_table_privilege(r, c.oid, p)",
      )
    ).rows;
    expect(can).toEqual([]);
  });
  it("can call only the functions meant for them", async () => {
    const list = async (role: string) =>
      (
        await s.db.query<{ f: string }>(
          "select n.nspname || '.' || p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'app') and has_function_privilege($1, p.oid, 'EXECUTE') order by 1",
          [role],
        )
      ).rows.map((r) => r.f);
    expect(await list("anon")).toEqual(["app.new_guest", "public.new_guest"]);
    expect(await list("authenticated")).toEqual([
      "app.act",
      "app.can_listen",
      "app.enter_workspace",
      "app.has_seat",
      "app.open_workspace",
      "app.read_state",
      "public.act",
      "public.enter_workspace",
      "public.open_workspace",
      "public.read_state",
    ]);
    expect(await list("service_role")).toEqual([]);
    const loose = (
      await s.db.query(
        "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'app') and not coalesce(p.proconfig::text like '%search_path=%', false)",
      )
    ).rows;
    expect(loose).toEqual([]);
  });
  it("hears only their own workspace, and cannot speak on its channel", async () => {
    ok(await s.act(asha, ws, "pay_deposit"));
    const hear = (who: string) =>
      s.as<{ payload: { rev: number } }>(who, "select payload from realtime.messages", [], `ws:${ws}`);
    const heard = await hear(asha);
    expect(heard.length).toBeGreaterThan(0);
    expect(Object.keys(heard[0].payload)).toEqual(["rev"]);
    expect(await hear(outsider)).toEqual([]);
    await expect(
      s.as(
        asha,
        "insert into realtime.messages (topic, extension, payload) values ($1, 'broadcast', '{}')",
        [`ws:${ws}`],
        `ws:${ws}`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
