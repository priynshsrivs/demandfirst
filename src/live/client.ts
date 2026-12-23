// Talks to the shared demo server. Every change is a request that the server may
// refuse; this file decides nothing. The rules are in supabase/migrations.
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { detectProduct } from "@/ai/attributes";
import { RuleError } from "@/data/rules";
import { notify, store, type Backend } from "@/data/store";
import type { AppState, LiveInfo, Receipt } from "@/data/types";
import { formatINR } from "@/lib/utils";
import { SERVER_KEY, SERVER_URL } from "./config";
import { remembered, setSession, type Link } from "./session";

type LiveState = AppState & { live: LiveInfo };
interface Reply {
  state: LiveState;
  result: Record<string, unknown> | null;
}
class NoAnswer extends RuleError {}
const SILENT = "The demo server did not answer. Check the connection and try again.";

const db = createClient(SERVER_URL, SERVER_KEY, {
  auth: { storageKey: "df-live-auth", detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
});

async function call(fn: string, args: Record<string, unknown> = {}): Promise<Reply> {
  const { data, error, status } = await db.rpc(fn, args);
  if (!error) return data as Reply;
  if (status === 0) throw new NoAnswer(SILENT);
  throw new RuleError(
    typeof error.message === "string" && error.code?.startsWith("DF")
      ? error.message
      : "The demo server could not do that. Try again.",
  );
}

/** Kept until it has been used, so that trying again does not take another of this network's places. */
let guest: { email: string; password: string } | null = null;

/** A guest account: a random id with a random password that is used once and forgotten. */
async function signIn() {
  if ((await db.auth.getSession()).data.session) {
    const { error } = await db.auth.getUser(); // guests are deleted after two days
    if (!error) return;
    if (error.name === "AuthRetryableFetchError") throw new NoAnswer(SILENT);
    await db.auth.signOut({ scope: "local" });
  }
  guest ??= (await call("new_guest")) as unknown as { email: string; password: string };
  // Supabase lets one network sign in 30 times at once, then once every two seconds. A room
  // on one Wi-Fi is one network, so wait in line. Each phone picks its own moment to ask again.
  for (const from = Date.now(); ;) {
    const { error } = await db.auth.signInWithPassword(guest);
    if (!error) break;
    if (error.name === "AuthRetryableFetchError") throw new NoAnswer(SILENT);
    if (error.status !== 429) {
      guest = null;
      throw new RuleError("Could not start a guest session. Try again.");
    }
    if (Date.now() - from > 180_000)
      throw new RuleError("Too many phones are joining from this network. Use mobile data, or try again in a minute.");
    setSession({ kind: "opening", line: true });
    await new Promise((r) => setTimeout(r, 1_500 + Math.random() * 3_000));
  }
  guest = null;
}

// ------------------------------------------------------------ staying in step

let id: string | null = null,
  channel: RealtimeChannel | null = null,
  timer: ReturnType<typeof setTimeout> | undefined,
  pushing = false;
const link = (l: Link) => {
  if (id) setSession({ kind: "on", link: l });
};

/** Messages wait while the guided demo is running. */
const say = (title: string, body?: string) => {
  if (store.mode() === "live") notify({ kind: "info", title, body });
};

/** Show a state from the server, unless a newer one is already on screen. */
function show(next: LiveState, mine = false) {
  const was = store.shared() as LiveState | null;
  if (!was || next.live.id !== id) return;
  if (next.live.rev < was.live.rev) {
    if (mine) void refresh();
    return;
  }
  const seen = Math.max(0, ...was.activity.map((a) => Number(a.id)));
  store.receive({ ...next, role: was.role });
  link(pushing ? "push" : "poll");
  if (mine || next.live.rev === was.live.rev) return;
  // Someone else did something: say what, once.
  const news = next.activity.find((a) => Number(a.id) > seen);
  if (news) say(news.text);
  else if (next.live.people > was.live.people)
    say("Someone joined this session", `${next.live.people} people are here now.`);
}

async function refresh() {
  if (!id) return;
  try {
    show((await call("read_state", { ws: id })).state);
  } catch (e) {
    if (e instanceof NoAnswer) link("lost");
    else if (/has ended/.test((e as Error).message)) {
      drop();
      notify({ kind: "info", title: "The shared session has ended", body: "You are back to the demo on this device." });
    }
  }
}
/** Ask now and then even when messages arrive, in case one is lost. */
function beat() {
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      if (document.hidden) beat();
      else void refresh().finally(beat);
    },
    pushing ? 25_000 : 6_000,
  );
}
const wake = () => {
  if (id && !document.hidden) {
    void refresh();
    beat();
  }
};

function follow(state: LiveState): LiveInfo {
  if (channel) void db.removeChannel(channel);
  id = state.live.id;
  remembered.set(id);
  store.enterLive(state, backend);
  setSession({ kind: "on", link: "poll" });
  const mine = (channel = db
    .channel(`ws:${id}`, { config: { private: true } })
    .on("broadcast", { event: "changed" }, ({ payload }: { payload: { rev?: number } }) => {
      if ((payload.rev ?? Infinity) > ((store.shared() as LiveState | null)?.live.rev ?? 0)) void refresh();
    }));
  void db.realtime.setAuth().then(() =>
    mine.subscribe((status) => {
      if (mine !== channel) return; // an earlier session's channel closing
      pushing = status === "SUBSCRIBED";
      if (pushing) void refresh();
      else link(navigator.onLine ? "poll" : "lost");
      beat();
    }),
  );
  for (const e of ["online", "focus"]) addEventListener(e, wake);
  addEventListener("offline", offline);
  document.addEventListener("visibilitychange", wake);
  beat();
  return state.live;
}
const offline = () => link("lost");
function drop() {
  if (channel) void db.removeChannel(channel);
  clearTimeout(timer);
  clearTimeout(answer);
  channel = null;
  id = null;
  pushing = false;
  for (const e of ["online", "focus"]) removeEventListener(e, wake);
  removeEventListener("offline", offline);
  document.removeEventListener("visibilitychange", wake);
  remembered.set(null);
  store.leaveLive();
  setSession({ kind: "off" });
}

// -------------------------------------------------------------------- actions

/** Every action is safe to repeat, so a request that got no answer is simply sent again, once. */
async function act(action: string, args: Record<string, unknown> = {}): Promise<Reply> {
  const clean = Object.fromEntries(
    Object.entries(args).map(([k, v]) => [k, typeof v === "string" ? v.split("\0").join("") : v]),
  );
  const send = () => call("act", { ws: id, action, args: clean });
  const reply = await send().catch((e) => {
    if (e instanceof NoAnswer && action !== "confirm_code") return send();
    throw e;
  });
  show(reply.state, true);
  return reply;
}

let answer: ReturnType<typeof setTimeout> | undefined;
/** If you take the lead, one simulated competitor may answer. The server decides whether, and how low. */
function rivalSoon(poolId: string) {
  clearTimeout(answer);
  answer = setTimeout(
    () =>
      void act("rival", { poolId })
        .then(({ result: r }) => {
          if (r)
            say(
              `${String(r.maker)} answered with ${formatINR(Number(r.price))}`,
              "A simulated rival. Bid lower or deliver sooner to lead again.",
            );
        })
        .catch(() => {
          /* no answer from a rival is also an answer */
        }),
    3500,
  );
}

const backend: Backend = {
  sendCode: async (phone) => (await act("send_code", { phone })).result as { code: string; end: string },
  confirmCode: async (code) => {
    await act("confirm_code", { code });
  },
  payDeposit: async () => {
    await act("pay_deposit");
  },
  postDemand: async ({ text, limit, qty, place }) => {
    const { state, result } = await act("post_demand", { text, limit, qty, place, requestId: crypto.randomUUID() });
    return state.demands.find((x) => x.id === result!.demandId)!;
  },
  join: async (poolId, demandId) => {
    await act("join", { poolId, demandId });
  },
  createPool: async (demandId) => {
    const text = store.shared()?.demands.find((d) => d.id === demandId)?.text ?? "";
    const { state, result } = await act("create_pool", { demandId, product: detectProduct(text) ?? "other" });
    return state.pools.find((p) => p.id === result!.poolId)!;
  },
  submitQuote: async (poolId, { price, days, note = "" }) => {
    await act("submit_quote", { poolId, price, days, note });
    rivalSoon(poolId);
  },
  award: async (poolId) => {
    await act("award", { poolId });
  },
  pay: async (poolId) => (await act("pay", { poolId })).result as unknown as Receipt,
  setRole: (role) => {
    const s = store.shared();
    if (s) store.receive({ ...s, role });
  },
  reset: async () => {
    clearTimeout(answer);
    await act("reset");
  },
};

// ----------------------------------------------------------- opening and closing

export async function open() {
  await signIn();
  return follow((await call("open_workspace")).state);
}
export async function enter(code: string) {
  await signIn();
  return follow((await call("enter_workspace", { code })).state);
}
export async function resume() {
  const ws = remembered.get();
  const { data } = await db.auth.getSession();
  if (!ws || !data.session) {
    remembered.set(null);
    throw new RuleError("There is no session to go back to.");
  }
  try {
    return follow((await call("read_state", { ws })).state);
  } catch (e) {
    if (!(e instanceof NoAnswer)) remembered.set(null);
    throw e;
  }
}
export function leave() {
  drop();
}

// --------------------------------------------------------------- try to break it

const HOODIE = "vit-hoodie";
const raw = async (path: string, init: RequestInit = {}) => {
  const token = (await db.auth.getSession()).data.session?.access_token;
  const r = await fetch(SERVER_URL + path, {
    ...init,
    headers: {
      apikey: SERVER_KEY,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });
  return { status: r.status, body: (await r.json().catch(() => null)) as { message?: string } | null };
};
const post = (fn: string, body: unknown) => raw(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(body) });
const ask = (action: string, args: unknown) => post("act", { ws: id, action, args });

/** Requests nobody should get away with. They go around the screens, straight to the server. */
const PROBES: Record<string, () => ReturnType<typeof raw>> = {
  table: () => raw("/rest/v1/demands?select=text,user_id", { headers: { "accept-profile": "app" } }),
  promote: () =>
    raw("/rest/v1/seats", {
      method: "PATCH",
      headers: { "content-profile": "app" },
      body: JSON.stringify({ is_admin: true }),
    }),
  neighbour: () => post("read_state", { ws: crypto.randomUUID() }),
  award: () => ask("award", { poolId: HOODIE }),
  ceiling: () => ask("submit_quote", { poolId: HOODIE, price: 5000, days: 12 }),
  negative: () => ask("submit_quote", { poolId: HOODIE, price: -1, days: 12 }),
  closed: () => ask("submit_quote", { poolId: "fest-tees", price: 100, days: 5 }),
  price: () => ask("pay", { poolId: HOODIE, price: 1, total: 1 }),
  inject: () => ask("join", { poolId: "vit-hoodie'; drop table app.pools; --", demandId: "1 or 1=1" }),
};
export async function probe(which: string) {
  const { status, body } = await PROBES[which]();
  return { status, message: body?.message ?? "No message", refused: status >= 400 };
}
