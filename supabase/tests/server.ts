// A throwaway Postgres (PGlite) with the real migrations and just enough of
// Supabase around them: roles, auth.uid(), and the realtime schema.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import type { AppState } from "../../src/data/types.ts";

const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (instance_id uuid, id uuid primary key default gen_random_uuid(), aud text, role text, email text, encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz not null default now(), updated_at timestamptz, confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
  create table auth.identities (provider_id text not null, user_id uuid not null references auth.users on delete cascade, identity_data jsonb not null, provider text not null, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  grant usage on schema auth to supabase_auth_admin; grant all on auth.users to supabase_auth_admin;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role; create extension pgcrypto schema extensions;
  create schema realtime; grant usage on schema realtime to anon, authenticated, service_role;
  create table realtime.messages (id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
  alter table realtime.messages enable row level security; grant select, insert on realtime.messages to anon, authenticated, service_role;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages (payload, event, topic, private, extension) values ($1, $2, $3, $4, 'broadcast') $$;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;`;

export type Live = {
  id: string;
  rev: number;
  people: number;
  seat: { admin: boolean; buyer: boolean; maker: boolean };
  codes: { buyer: string; maker: string } | null;
};
export type Body = {
  state: AppState & { live: Live };
  result: Record<string, unknown> | null;
  message?: string;
  code?: string;
};
export interface Answer {
  status: number;
  body: Body;
}

/** Moves every bid back in time, which the "bids only improve" trigger would otherwise refuse. */
export const aMinuteLater =
  "alter table app.quotes disable trigger quotes_only_improve; update app.quotes set at = at - interval '1 minute'; alter table app.quotes enable trigger quotes_only_improve;";

export async function startServer() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  for (const f of readdirSync("supabase/migrations")
    .filter((x) => !x.includes("cron"))
    .sort())
    await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));

  /** Run SQL exactly as the Data API would for this person. */
  const as = <T>(user: string | null, sql: string, params: unknown[] = [], topic = "") =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [
        JSON.stringify(user ? { sub: user, role: "authenticated" } : { role: "anon" }),
        topic,
      ]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  const call = async (user: string | null, sql: string, params: unknown[] = []): Promise<Answer> => {
    const [row] = await as<{ body: Body; status: string | null }>(
      user,
      `with r as materialized (select ${sql} as body) select body, (select current_setting('response.status', true) from r) as status from r`,
      params,
    );
    return { status: Number(row.status || 200), body: row.body };
  };
  return {
    db,
    as,
    async person() {
      return (
        await db.query<{ id: string }>(
          "insert into auth.users (email) values ('guest-' || gen_random_uuid() || '@guest.demandfirst.invalid') returning id",
        )
      ).rows[0].id;
    },
    guest: () =>
      call(null, "public.new_guest()") as Promise<{
        status: number;
        body: { email?: string; password?: string; message?: string };
      }>,
    open: (user: string | null) => call(user, "public.open_workspace()"),
    enter: (user: string | null, code: string) => call(user, "public.enter_workspace($1)", [code]),
    read: (user: string | null, ws: string) => call(user, "public.read_state($1)", [ws]),
    act: (user: string | null, ws: string, action: string, args: unknown = {}) =>
      call(user, "public.act($1, $2, $3::jsonb)", [ws, action, JSON.stringify(args)]),
    close: () => db.close(),
  };
}
export type Server = Awaited<ReturnType<typeof startServer>>;
