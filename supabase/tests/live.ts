// Attacks the real demo server over HTTP, the way a stranger would: only the
// public key, no database access. Run with: npm run test:live
// It opens one session that expires by itself, and prints one line per check.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SERVER_KEY, SERVER_URL } from "../../src/live/config.ts";
import type { Body } from "./server.ts";

const HOODIE = "vit-hoodie";
let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failed++;
  console.log(
    `${ok ? "pass" : "FAIL"}  ${name}${detail === "" ? "" : `  [${typeof detail === "string" ? detail : JSON.stringify(detail)}]`}`,
  );
};

async function http(path: string, token = SERVER_KEY, init: RequestInit = {}) {
  const r = await fetch(SERVER_URL + path, {
    ...init,
    headers: {
      apikey: SERVER_KEY,
      ...(token === SERVER_KEY ? {} : { authorization: `Bearer ${token}` }),
      "content-type": "application/json",
      ...init.headers,
    },
  });
  const text = await r.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: r.status, body: body as Body & { message?: string } };
}
async function guest() {
  const db = createClient(SERVER_URL, SERVER_KEY, { auth: { persistSession: false } });
  const made = await db.rpc("new_guest");
  if (made.error) throw new Error(`No guest account: ${made.error.message}`);
  const { data, error } = await db.auth.signInWithPassword(made.data as { email: string; password: string });
  if (error) throw error;
  const token = data.session.access_token;
  const rpc = (fn: string, body: unknown) =>
    http(`/rest/v1/rpc/${fn}`, token, { method: "POST", body: JSON.stringify(body) });
  return {
    db,
    token,
    id: data.user.id,
    rpc,
    act: (ws: string, action: string, args: unknown = {}) => rpc("act", { ws, action, args }),
  };
}
/**
 * Listens on a workspace channel and records when each message lands. The live
 * service sleeps when nobody is connected, so a first try may fail and be
 * retried. Being told "Unauthorized" is final.
 */
async function listen(db: SupabaseClient, ws: string) {
  const got: { rev: number; at: number }[] = [];
  await db.realtime.setAuth();
  const status = await new Promise<string>((done) => {
    db.channel(`ws:${ws}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, ({ payload }) =>
        got.push({ rev: (payload as { rev: number }).rev, at: performance.now() }),
      )
      .subscribe((s, e) => {
        if (s === "SUBSCRIBED") done(s);
        else if (/Unauthorized/.test(e?.message ?? "")) done("not allowed");
      });
    setTimeout(() => done("no answer"), 20_000);
  });
  return { got, status };
}
const until = async (f: () => boolean, ms = 6000) => {
  const end = Date.now() + ms;
  while (!f() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
  return f();
};
const refused = (
  name: string,
  r: { status: number; body: { message?: string } },
  status: number | number[],
  say?: RegExp,
) =>
  check(
    name,
    [status].flat().includes(r.status) && (!say || say.test(r.body?.message ?? "")),
    `${r.status} ${r.body?.message ?? JSON.stringify(r.body).slice(0, 90)}`,
  );

const [host, buyer, maker, stranger] = await Promise.all([guest(), guest(), guest(), guest()]);
const opened = await host.rpc("open_workspace", {});
const ws = opened.body.state.live.id,
  codes = opened.body.state.live.codes!;
const hoodie = (b: Body) => b.state.pools.find((p) => p.id === HOODIE)!;
check("a host opens a session with 500 verified buyers", opened.status === 200 && hoodie(opened.body).buyers === 500);
const [asBuyer, asMaker] = await Promise.all([
  buyer.rpc("enter_workspace", { code: codes.buyer }),
  maker.rpc("enter_workspace", { code: codes.maker }),
]);
check(
  "two more people take their seats",
  asBuyer.status === 200 &&
    asMaker.status === 200 &&
    asMaker.body.state.live.seat.maker &&
    !asMaker.body.state.live.seat.admin,
);
check(
  "only the host is told the join codes",
  asBuyer.body.state.live.codes === null && asMaker.body.state.live.codes === null,
);

console.log("\nLive updates");
const [onLaptop, onPhone, outside] = await Promise.all([
  listen(host.db, ws),
  listen(buyer.db, ws),
  listen(stranger.db, ws),
]);
check(
  "members can listen",
  onLaptop.status === "SUBSCRIBED" && onPhone.status === "SUBSCRIBED",
  `${onLaptop.status}, ${onPhone.status}`,
);
check("a stranger cannot", outside.status === "not allowed", outside.status);
const times: number[] = [];
for (const price of [605, 603, 601]) {
  const sent = performance.now(),
    before = onLaptop.got.length;
  const bid = await maker.act(ws, "submit_quote", { poolId: HOODIE, price, days: 12 });
  if (bid.status !== 200) {
    check(`bid ${price}`, false, bid.body.message);
    continue;
  }
  if (await until(() => onLaptop.got.length > before && onPhone.got.length >= onLaptop.got.length))
    times.push(Math.round(onLaptop.got[before].at - sent));
}
check("three bids reach both other people", times.length === 3, `${times.join(", ")} ms after the bid was sent`);
const seen = await buyer.rpc("read_state", { ws });
check(
  "and they read the new price",
  seen.body.state.quotes.some((q) => q.poolId === HOODIE && q.price === 601),
);
const fake = JSON.stringify({
  messages: [{ topic: `ws:${ws}`, event: "changed", payload: { rev: 1e9 }, private: true }],
});
await buyer.db.getChannels()[0].send({ type: "broadcast", event: "changed", payload: { rev: 1e9 } });
await Promise.all(
  [buyer, stranger].map((p) => http("/realtime/v1/api/broadcast", p.token, { method: "POST", body: fake })),
);
await new Promise((r) => setTimeout(r, 1200));
check("nobody can fake an update, not even a member", !onLaptop.got.some((m) => m.rev === 1e9));

console.log("\nReading other people's data");
for (const table of ["demands", "memberships", "seats", "workspaces", "secrets", "phone_codes", "quotes"])
  refused(
    `read table ${table}`,
    await http(`/rest/v1/${table}?select=*`, buyer.token, { headers: { "accept-profile": "app" } }),
    [401, 403, 404, 406],
  );
refused(
  "read the accounts table",
  await http("/rest/v1/users?select=*", buyer.token, { headers: { "accept-profile": "auth" } }),
  [401, 403, 404, 406],
);
refused("list accounts through the admin endpoint", await http("/auth/v1/admin/users", buyer.token), [401, 403]);
refused("read a session without a seat", await stranger.rpc("read_state", { ws }), 403);
refused("act in a session without a seat", await stranger.act(ws, "reset"), 403);
refused(
  "read a session without signing in",
  await http("/rest/v1/rpc/read_state", SERVER_KEY, { method: "POST", body: JSON.stringify({ ws }) }),
  [401, 403],
);
await buyer.act(ws, "post_demand", {
  text: "Private wording nobody else should see",
  limit: 800,
  qty: 1,
  place: "VIT Vellore",
  requestId: crypto.randomUUID(),
});
const views = await Promise.all([host, maker].map((p) => p.rpc("read_state", { ws })));
check(
  "a buyer's words reach neither the host nor a manufacturer",
  views.every((v) => v.status === 200 && !JSON.stringify(v.body).includes("Private wording")),
);
check(
  "no reply carries another person's account id",
  views.every((v) => !JSON.stringify(v.body).includes(buyer.id)),
);

console.log("\nAccounts");
refused(
  "register with an email address",
  await http("/auth/v1/signup", SERVER_KEY, {
    method: "POST",
    body: JSON.stringify({ email: `someone-${Date.now()}@example.com`, password: crypto.randomUUID() }),
  }),
  [403, 422, 500],
);
refused(
  "change my own seat to admin",
  await http("/rest/v1/seats", buyer.token, {
    method: "PATCH",
    headers: { "content-profile": "app" },
    body: JSON.stringify({ is_admin: true }),
  }),
  [401, 403, 404, 406],
);
const [head, claims, sig] = maker.token.split(".");
const forged = [
  head,
  Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(claims, "base64url").toString()), sub: host.id })).toString(
    "base64url",
  ),
  sig,
].join(".");
refused(
  "use a token edited to name the host",
  await http("/rest/v1/rpc/act", forged, { method: "POST", body: JSON.stringify({ ws, action: "reset", args: {} }) }),
  401,
);
refused("guess a join code", await stranger.rpc("enter_workspace", { code: "ABCD2345" }), 404);

console.log("\nBreaking the rules");
refused(
  "a buyer places a bid",
  await buyer.act(ws, "submit_quote", { poolId: HOODIE, price: 500, days: 5 }),
  403,
  /Only manufacturers/,
);
refused(
  "a manufacturer joins as a buyer",
  await maker.act(ws, "post_demand", {
    text: "hoodie",
    limit: 800,
    qty: 1,
    place: "VIT Vellore",
    requestId: crypto.randomUUID(),
  }),
  403,
);
refused(
  "a manufacturer raises a bid",
  await maker.act(ws, "submit_quote", { poolId: HOODIE, price: 640, days: 12 }),
  409,
  /only go down/,
);
refused(
  "a bid above the ceiling",
  await host.act(ws, "submit_quote", { poolId: HOODIE, price: 790, days: 12 }),
  422,
  /ceiling/,
);
refused("a bid with paise", await maker.act(ws, "submit_quote", { poolId: HOODIE, price: 599.5, days: 12 }), 422);
refused(
  "a bid on a closed order",
  await maker.act(ws, "submit_quote", { poolId: "fest-tees", price: 100, days: 5 }),
  409,
  /closed/,
);
refused("a buyer accepts a bid", await buyer.act(ws, "award", { poolId: HOODIE }), 403, /Only the host/);
refused("a manufacturer accepts a bid", await maker.act(ws, "award", { poolId: HOODIE }), 403, /Only the host/);
refused("a buyer resets the session", await buyer.act(ws, "reset"), 403, /Only the host/);
refused("an unknown action", await host.act(ws, "drop_everything"), 404);
refused(
  "a database command as a pool name",
  await buyer.act(ws, "join", { poolId: "x'; drop table app.pools; --", demandId: "1 or 1=1" }),
  404,
);

console.log("\nMoney");
const script = "<img src=x onerror=alert(1)> hoodie";
const demand = await buyer.act(ws, "post_demand", {
  text: script,
  limit: 700,
  qty: 2,
  place: "VIT Vellore",
  requestId: crypto.randomUUID(),
});
check("a script is stored as plain text, never run", demand.body.state.demands[0].text === script);
const demandId = demand.body.result!.demandId;
const code = await buyer.act(ws, "send_code", { phone: "9876543210" });
refused(
  "a wrong text message code",
  await buyer.act(ws, "confirm_code", { code: "000000" === code.body.result!.code ? "111111" : "000000" }),
  422,
);
await buyer.act(ws, "confirm_code", { code: code.body.result!.code });
const joins = await Promise.all([1, 2, 3].map(() => buyer.act(ws, "join", { poolId: HOODIE, demandId })));
const after = hoodie((await host.rpc("read_state", { ws })).body);
check(
  "joining three times at once counts one person",
  joins.every((j) => j.status === 200) && after.buyers === 501,
  `${after.buyers} buyers`,
);
refused("paying before a bid is accepted", await buyer.act(ws, "pay", { poolId: HOODIE }), 409);
const award = await host.act(ws, "award", { poolId: HOODIE });
check("the host accepts the best bid", hoodie(award.body).award?.price === 601, hoodie(award.body).award);
refused(
  "a bid after the award",
  await maker.act(ws, "submit_quote", { poolId: HOODIE, price: 500, days: 10 }),
  409,
  /closed/,
);
refused(
  "paying a price I choose",
  await buyer.act(ws, "pay", { poolId: HOODIE, price: 1, fee: 0, total: 1 }),
  422,
  /may not/,
);
const paid = await Promise.all([1, 2, 3].map(() => buyer.act(ws, "pay", { poolId: HOODIE })));
const receipts = paid.map((p) => p.body.result as { total: number; ref: string });
check(
  "paying three times at once costs 2 × ₹631.05, once",
  receipts.every((r) => r.total === 1262.1 && r.ref === receipts[0].ref),
  receipts[0],
);
const reset = await host.act(ws, "reset");
check(
  "a reset brings back 500 buyers and three bids",
  hoodie(reset.body).buyers === 500 && reset.body.state.quotes.filter((q) => q.poolId === HOODIE).length === 3,
);

console.log("\nFloods");
const flood = await Promise.all(Array.from({ length: 70 }, () => stranger.act(ws, "reset")));
check(
  "the 61st request in a minute is turned away",
  flood.some((r) => r.status === 429),
  `${flood.filter((r) => r.status === 429).length} of 70 stopped`,
);
const huge = await maker.act(ws, "submit_quote", { poolId: HOODIE, price: 600, days: 12, note: "x".repeat(100_000) });
refused("an oversized request", huge, [413, 422]);

await Promise.all([host, buyer, stranger].map((p) => p.db.removeAllChannels()));
console.log(failed ? `\n${failed} checks failed` : "\nEvery check passed");
process.exit(failed ? 1 : 0);
