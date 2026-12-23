-- DemandFirst shared demo: tables, access rules and helpers.
--
-- Everything lives in the schema `app`, which the Data API does not expose.
-- A browser can only call the few functions in `public` (next file). Row level
-- security is on for every table as a second lock, in case that ever changes.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- ------------------------------------------------------------------ tables

-- One isolated copy of the demo. It disappears a day after it is opened.
create table app.workspaces (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references auth.users (id) on delete cascade,
  buyer_code text not null unique,
  maker_code text not null unique,
  rev bigint not null default 1,
  seeded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index workspaces_host on app.workspaces (host);
create index workspaces_expires on app.workspaces (expires_at);

-- Who may do what. Only the server writes this table; no browser decides a role.
create table app.seats (
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  is_admin boolean not null default false,
  is_buyer boolean not null default false,
  maker_id text,
  via text check (via in ('otp', 'deposit')),
  phone_hash bytea,                                       -- keyed hash, never the number
  phone_end text check (phone_end ~ '^[0-9]{2}$'),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index seats_user on app.seats (user_id);

create table app.makers (
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  id text not null,
  name text not null,
  city text not null,
  rating numeric(2, 1) not null check (rating between 0 and 5),
  orders integer not null check (orders >= 0),
  user_id uuid references auth.users (id) on delete set null,   -- null: a simulated rival
  primary key (workspace_id, id)
);
create index makers_user on app.makers (user_id);

create table app.pools (
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  id text not null,
  position integer not null,
  brief jsonb not null,                                   -- title, spec, price guide
  target integer not null check (target > 0),
  ceiling integer not null check (ceiling > 0),
  opened_at timestamptz not null,
  closes_at timestamptz not null,
  finished boolean not null default false,
  base jsonb not null,                                    -- the seed's head counts; people who join are added on top
  created_by uuid references auth.users (id) on delete set null,
  award_quote text,
  award_at timestamptz,
  award_price integer,
  award_units integer,
  primary key (workspace_id, id),
  check ((award_quote is null) = (award_price is null) and (award_price is null) = (award_units is null))
);
create index pools_creator on app.pools (created_by);

create table app.quotes (
  workspace_id uuid not null,
  id text not null,
  pool_id text not null,
  maker_id text not null,
  price integer not null check (price > 0),
  days integer not null check (days between 3 and 60),
  note text not null default '' check (length(note) <= 120),
  at timestamptz not null default now(),
  history jsonb not null,
  primary key (workspace_id, id),
  unique (workspace_id, pool_id, maker_id),
  foreign key (workspace_id, pool_id) references app.pools (workspace_id, id) on delete cascade,
  foreign key (workspace_id, maker_id) references app.makers (workspace_id, id) on delete cascade
);
create index quotes_maker on app.quotes (workspace_id, maker_id);

create table app.demands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null,                               -- makes a repeated request harmless
  text text not null check (length(text) between 3 and 160),
  max_price integer not null check (max_price between 10 and 200000),
  qty integer not null check (qty between 1 and 5),
  place text not null check (place in ('VIT Vellore', 'VIT Chennai', 'VIT-AP', 'VIT Bhopal', 'Chennai', 'Bengaluru', 'Hyderabad', 'Pune', 'Delhi', 'Coimbatore')),
  at timestamptz not null default now(),
  pool_id text,
  unique (workspace_id, user_id, request_id)
);
create index demands_user on app.demands (user_id);

create table app.memberships (
  workspace_id uuid not null,
  pool_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  demand_id uuid not null references app.demands (id) on delete cascade,
  qty integer not null check (qty between 1 and 5),
  max_price integer not null,
  place text not null,
  via text check (via in ('otp', 'deposit')),
  standing text not null check (standing in ('verified', 'unverified', 'repeated-phone', 'limit-too-low')),
  joined_at timestamptz not null default now(),
  paid_at timestamptz,
  paid_price integer,
  paid_ref text,
  primary key (workspace_id, pool_id, user_id),           -- one place per person per pool
  foreign key (workspace_id, pool_id) references app.pools (workspace_id, id) on delete cascade,
  check (paid_at is null or standing = 'verified')
);
create index memberships_user on app.memberships (user_id);
create index memberships_demand on app.memberships (demand_id);

create table app.activity (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  pool_id text,
  at timestamptz not null default now(),
  kind text not null check (kind in ('join', 'quote', 'award', 'pay', 'pool', 'flag')),
  text text not null
);
create index activity_recent on app.activity (workspace_id, at desc);

create table app.phone_codes (
  workspace_id uuid not null,
  user_id uuid not null,
  code_hash bytea not null,
  phone_hash bytea not null,
  phone_end text not null,
  expires_at timestamptz not null default now() + interval '5 minutes',
  tries integer not null default 0,
  primary key (workspace_id, user_id),
  foreign key (workspace_id, user_id) references app.seats (workspace_id, user_id) on delete cascade
);

create unlogged table app.rate_limits (
  bucket text not null,
  starts_at timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, starts_at)
);

-- The key for every hash. Made here, never shown to anyone, never in the repository.
create table app.secrets (name text primary key, value bytea not null);
insert into app.secrets values ('pepper', extensions.gen_random_bytes(32));

-- The starting data, and the lowest price each simulated rival will go to.
create table app.seed (only_row boolean primary key default true check (only_row), data jsonb not null, floors jsonb not null);

-- A bid can only improve, whatever code writes it.
create function app.guard_quote() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.price >= old.price or new.days > old.days or new.pool_id <> old.pool_id or new.maker_id <> old.maker_id then
    raise exception using errcode = 'DF409', message = 'Bids only go down.';
  end if;
  return new;
end $$;
create trigger quotes_only_improve before update on app.quotes for each row execute function app.guard_quote();

-- ------------------------------------------------------ row level security

create function app.has_seat(ws uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.seats s join app.workspaces w on w.id = s.workspace_id
    where s.workspace_id = ws and s.user_id = (select auth.uid()) and w.expires_at > now())
$$;

alter table app.workspaces enable row level security;
alter table app.seats enable row level security;
alter table app.makers enable row level security;
alter table app.pools enable row level security;
alter table app.quotes enable row level security;
alter table app.demands enable row level security;
alter table app.memberships enable row level security;
alter table app.activity enable row level security;
alter table app.phone_codes enable row level security;
alter table app.rate_limits enable row level security;
alter table app.secrets enable row level security;
alter table app.seed enable row level security;

-- Personal rows: only your own.
create policy "own demands" on app.demands for select to authenticated using (user_id = (select auth.uid()));
create policy "own memberships" on app.memberships for select to authenticated using (user_id = (select auth.uid()));
create policy "own seat" on app.seats for select to authenticated using (user_id = (select auth.uid()));
-- Shared rows: only your own workspace.
create policy "workspace makers" on app.makers for select to authenticated using (app.has_seat(workspace_id));
create policy "workspace pools" on app.pools for select to authenticated using (app.has_seat(workspace_id));
create policy "workspace quotes" on app.quotes for select to authenticated using (app.has_seat(workspace_id));
create policy "workspace activity" on app.activity for select to authenticated using (app.has_seat(workspace_id));
-- No policy at all, so nobody: workspaces (join codes), phone_codes, rate_limits, secrets, seed.

revoke all on all tables in schema app from public, anon, authenticated;
grant select on app.demands, app.memberships, app.quotes, app.activity to authenticated;
grant select (workspace_id, user_id, is_admin, is_buyer, maker_id, via, phone_end, joined_at) on app.seats to authenticated;
grant select (workspace_id, id, name, city, rating, orders) on app.makers to authenticated;
grant select (workspace_id, id, position, brief, target, ceiling, opened_at, closes_at, finished, base, award_quote, award_at, award_price, award_units) on app.pools to authenticated;

-- Live updates carry only a revision number. Members of a workspace may listen
-- to its channel; nobody may write to it, because there is no insert policy.
create function app.can_listen(topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.seats s join app.workspaces w on w.id = s.workspace_id
    where 'ws:' || s.workspace_id = topic and s.user_id = (select auth.uid()) and w.expires_at > now())
$$;
create policy "members listen to their workspace" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and app.can_listen((select realtime.topic())));

-- ----------------------------------------------------------------- helpers

create function app.fail(status integer, message text) returns void language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'DF' || status, message = message;
end $$;

-- An error as data: the caller's rate limit count survives, which a raised error would undo.
create function app.refuse(status integer, message text) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform set_config('response.status', status::text, true);
  return jsonb_build_object('code', 'DF' || status, 'message', message);
end $$;

-- Count one request. False once there have been more than `most` in this window.
create function app.hit(p_bucket text, most integer, seconds integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into app.rate_limits as r (bucket, starts_at)
    values (p_bucket, to_timestamp(floor(extract(epoch from now()) / seconds) * seconds))
    on conflict (bucket, starts_at) do update set hits = r.hits + 1
    returning r.hits into n;
  return n <= most;
end $$;

create function app.keyed_hash(value text) returns bytea language sql stable security definer set search_path = '' as $$
  select extensions.hmac(convert_to(value, 'utf8'), (select s.value from app.secrets s where s.name = 'pepper'), 'sha256')
$$;

create function app.ms(t timestamptz) returns bigint language sql immutable set search_path = '' as $$
  select floor(extract(epoch from t) * 1000)::bigint
$$;

-- ₹3,05,000 and ₹640.50, the way the app writes money.
create function app.inr(n numeric) returns text language sql immutable set search_path = '' as $$
  select '₹' || regexp_replace(left(d, greatest(length(d) - 3, 0)), '(\d)(?=(\d\d)+$)', '\1,', 'g')
    || case when length(d) > 3 then ',' else '' end || right(d, 3)
    || case when n <> trunc(n) then substr(to_char(n - trunc(n), 'FM0.00'), 2) else '' end
  from (select trunc(n)::bigint::text as d) x
$$;

-- What a buyer pays per unit: the bid plus our 5%.
create function app.all_in(price integer) returns numeric language sql immutable set search_path = '' as $$
  select price + round(price * 0.05, 2)
$$;

-- Trimmed, one line, and without control or text-direction characters.
create function app.clean(value text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(coalesce(value, ''), '[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', '', 'g'), '[[:cntrl:][:space:]]+', ' ', 'g'))
$$;

-- A whole number from the request, or a refusal.
create function app.whole(args jsonb, key text, least_ok bigint, most_ok bigint, message text) returns integer language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if jsonb_typeof(args -> key) = 'number' then v := (args ->> key)::numeric; end if;
  if v is null or v <> trunc(v) or v < least_ok or v > most_ok then
    raise exception using errcode = 'DF422', message = message;
  end if;
  return v::integer;
end $$;

create function app.as_uuid(value text) returns uuid language sql immutable set search_path = '' as $$
  select case when value ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then value::uuid end
$$;

create function app.new_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(b, i) % 31, 1), '')
  from (select extensions.gen_random_bytes(8) as b) x, generate_series(0, 7) i
$$;
