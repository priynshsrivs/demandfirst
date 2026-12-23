// Gives a visitor a guest account, so a phone can join a shared demo with one
// scan. The account is a random id with a random password: no name, no email,
// no phone. The admin key stays here; the browser only gets its own session.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const SITES = ["https://priynshsrivs.github.io"];
const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const headers = {
    "access-control-allow-origin": SITES.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin) ? origin : SITES[0],
    "access-control-allow-headers": "apikey, authorization, content-type, x-client-info",
    "access-control-allow-methods": "POST",
    "cache-control": "no-store",
    vary: "origin",
  };
  const say = (status: number, body: unknown) => Response.json(body, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return say(405, { message: "Use POST." });

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
  // Set by the platform's edge, so a caller cannot choose it. Only a keyed hash is kept, for an hour's count.
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown";
  const { data: allowed, error: gate } = await admin.rpc("guest_allowed", { ip });
  if (gate) { console.error("gate", gate.code); return say(503, { message: "The demo server is not ready. The demo on this device still works." }); }
  if (!allowed) return say(429, { message: "Too many people joined from this network in the last hour. Try again later." });

  const email = `guest-${crypto.randomUUID()}@guest.demandfirst.invalid`;
  const password = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (made.error) { console.error("create", made.error.code); return say(503, { message: "Could not start a guest session. Try again." }); }
  const { data, error } = await createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, options).auth.signInWithPassword({ email, password });
  if (error || !data.session) { console.error("sign in", error?.code); return say(503, { message: "Could not start a guest session. Try again." }); }
  return say(200, { access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
