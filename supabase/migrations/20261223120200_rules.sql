-- DemandFirst shared demo: the rules, and the only functions a browser can call.
-- The same rules exist in TypeScript (src/data/rules.ts) for the offline demo;
-- supabase/tests compares the two.

-- ------------------------------------------------------- counting and ranking

-- Verified units by the most each buyer will pay.
create function app.depth(p app.pools) returns table (max_price integer, units bigint) language sql stable set search_path = '' as $$
  select l.max_price, sum(l.units)::bigint from (
    select (e ->> 0)::integer as max_price, (e ->> 1)::bigint as units from jsonb_array_elements(p.base -> 'limits') e
    union all
    select least(m.max_price, p.ceiling), m.qty from app.memberships m
      where m.workspace_id = p.workspace_id and m.pool_id = p.id and m.standing = 'verified'
  ) l group by l.max_price
$$;
create function app.units_of(p app.pools) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(d.units), 0)::bigint from app.depth(p) d
$$;
-- Verified units that would still buy at this bid, once the fee is added.
create function app.units_at(p app.pools, price integer) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(d.units), 0)::bigint from app.depth(p) d where d.max_price >= app.all_in(price)
$$;
create function app.is_open(p app.pools) returns boolean language sql stable set search_path = '' as $$
  select not p.finished and p.award_price is null and p.closes_at > now()
$$;

-- 65% price, 20% rating, 15% delivery. A tie goes to the lower price, then the earlier bid.
create function app.ranked(ws uuid, p_pool text) returns table (quote_id text, maker_id text, price integer, days integer, at timestamptz, place bigint) language sql stable set search_path = '' as $$
  select x.id, x.maker_id, x.price, x.days, x.at,
    row_number() over (order by 0.65::float8 * (x.min_price::float8 / x.price) + 0.2::float8 * (x.rating::float8 / 5) + 0.15::float8 * (x.min_days::float8 / x.days) desc, x.price, x.at)
  from (
    select q.*, m.rating, min(q.price) over () as min_price, min(q.days) over () as min_days
    from app.quotes q join app.makers m on m.workspace_id = q.workspace_id and m.id = q.maker_id
    where q.workspace_id = ws and q.pool_id = p_pool
  ) x
$$;

-- --------------------------------------------------------- what a person sees

create function app.receipt(m app.memberships) returns jsonb language sql immutable set search_path = '' as $$
  select case when m.paid_at is not null then jsonb_build_object(
    'at', app.ms(m.paid_at), 'unitPrice', m.paid_price, 'qty', m.qty, 'goods', m.paid_price * m.qty,
    'fee', round(m.paid_price * 0.05, 2) * m.qty, 'total', app.all_in(m.paid_price) * m.qty, 'ref', m.paid_ref) end
$$;

create function app.pool_json(p app.pools, viewer uuid) returns jsonb language sql stable set search_path = '' as $$
  with joined as (
    select m.* from app.memberships m where m.workspace_id = p.workspace_id and m.pool_id = p.id
  ), n as (
    select count(*) filter (where standing = 'verified') as verified,
      count(*) filter (where standing = 'verified' and via = 'otp') as otp,
      count(*) filter (where standing = 'verified' and via = 'deposit') as deposit,
      count(*) filter (where standing = 'unverified') as unverified,
      count(*) filter (where standing in ('repeated-phone', 'limit-too-low')) as flagged,
      coalesce(sum(qty) filter (where paid_at is not null), 0) as paid
    from joined
  ), places as (
    select x.place, sum(x.n) as n from (
      select e.key as place, e.value::bigint as n from jsonb_each_text(p.base -> 'places') e
      union all select j.place, 1 from joined j where j.standing = 'verified'
    ) x group by x.place
  )
  select p.brief || jsonb_build_object(
    'id', p.id, 'target', p.target, 'ceiling', p.ceiling, 'openedAt', app.ms(p.opened_at), 'closesAt', app.ms(p.closes_at),
    'status', case when p.finished then 'delivered' when p.award_price is not null then 'awarded' when app.units_of(p) >= p.target then 'bidding' else 'pooling' end,
    'limits', (select coalesce(jsonb_agg(jsonb_build_array(d.max_price, d.units) order by d.max_price desc), '[]') from app.depth(p) d),
    'buyers', (p.base ->> 'buyers')::bigint + n.verified,
    'places', (select coalesce(jsonb_object_agg(places.place, places.n), '{}') from places),
    'via', jsonb_build_object('otp', (p.base -> 'via' ->> 'otp')::bigint + n.otp, 'deposit', (p.base -> 'via' ->> 'deposit')::bigint + n.deposit),
    'excluded', jsonb_build_object('unverified', (p.base -> 'excluded' ->> 'unverified')::bigint + n.unverified, 'flagged', (p.base -> 'excluded' ->> 'flagged')::bigint + n.flagged),
    'award', case when p.award_price is not null then jsonb_build_object('quoteId', p.award_quote, 'at', app.ms(p.award_at), 'price', p.award_price, 'units', p.award_units) end,
    'paidUnits', (p.base ->> 'paidUnits')::bigint + n.paid,
    'createdByYou', coalesce(p.created_by = viewer, false))
  from n
$$;

-- Totals for everyone, personal rows only for their owner, join codes only for the host.
create function app.state(seat app.seats) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', 4, 'seededAt', app.ms(w.seeded_at), 'role', case when seat.is_buyer then 'buyer' else 'maker' end,
    'you', jsonb_build_object('via', seat.via, 'phoneEnd', seat.phone_end), 'makerId', coalesce(seat.maker_id, ''),
    'pools', (select jsonb_agg(app.pool_json(p, seat.user_id) order by p.position, p.opened_at) from app.pools p where p.workspace_id = w.id),
    'makers', (select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'city', m.city, 'rating', m.rating, 'orders', m.orders) order by m.id) from app.makers m where m.workspace_id = w.id),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'poolId', q.pool_id, 'makerId', q.maker_id, 'price', q.price, 'days', q.days, 'note', q.note, 'at', app.ms(q.at), 'history', q.history) order by q.at), '[]') from app.quotes q where q.workspace_id = w.id),
    'demands', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'text', d.text, 'limit', d.max_price, 'qty', d.qty, 'place', d.place, 'at', app.ms(d.at), 'poolId', d.pool_id) order by d.at desc), '[]') from app.demands d where d.workspace_id = w.id and d.user_id = seat.user_id),
    'memberships', (select coalesce(jsonb_agg(jsonb_build_object('poolId', m.pool_id, 'demandId', m.demand_id, 'qty', m.qty, 'limit', m.max_price, 'place', m.place, 'standing', m.standing, 'joinedAt', app.ms(m.joined_at), 'paid', app.receipt(m)) order by m.joined_at), '[]') from app.memberships m where m.workspace_id = w.id and m.user_id = seat.user_id),
    'activity', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'poolId', a.pool_id, 'at', app.ms(a.at), 'kind', a.kind, 'text', a.text) order by a.at desc, a.id desc), '[]') from (select * from app.activity a where a.workspace_id = w.id order by a.at desc, a.id desc limit 40) a),
    'live', jsonb_build_object(
      'id', w.id, 'rev', w.rev, 'expiresAt', app.ms(w.expires_at),
      'seat', jsonb_build_object('admin', seat.is_admin, 'buyer', seat.is_buyer, 'maker', seat.maker_id is not null),
      'people', (select count(*) from app.seats s where s.workspace_id = w.id),
      'codes', case when seat.is_admin then jsonb_build_object('buyer', w.buyer_code, 'maker', w.maker_code) end))
  from app.workspaces w where w.id = seat.workspace_id
$$;

-- ------------------------------------------------------------------- actions
-- Each takes the caller's seat, already checked, and the untrusted request.

create function app.note(ws uuid, p_kind text, p_pool text, p_text text) returns void language sql set search_path = '' as $$
  insert into app.activity (workspace_id, kind, pool_id, text) values (ws, p_kind, p_pool, p_text)
$$;

-- Lock the pool for the rest of the transaction, so two people cannot change it at once.
create function app.lock_pool(ws uuid, p_id text) returns app.pools language plpgsql set search_path = '' as $$
declare p app.pools;
begin
  select * into p from app.pools x where x.workspace_id = ws and x.id = p_id for update;
  if not found then perform app.fail(404, 'This pool no longer exists.'); end if;
  return p;
end $$;

create function app.fill(ws uuid) returns void language plpgsql set search_path = '' as $$
declare s jsonb := (select data from app.seed);
begin
  insert into app.pools (workspace_id, id, position, brief, target, ceiling, opened_at, closes_at, finished, base, award_quote, award_at, award_price, award_units)
    select ws, p ->> 'id', n, p - '{id,target,ceiling,openedAt,closesAt,status,limits,buyers,places,via,excluded,award,paidUnits}'::text[],
      (p ->> 'target')::integer, (p ->> 'ceiling')::integer,
      now() + (p ->> 'openedAt')::bigint * interval '1 millisecond', now() + (p ->> 'closesAt')::bigint * interval '1 millisecond', p ->> 'status' = 'delivered',
      jsonb_build_object('limits', p -> 'limits', 'buyers', p -> 'buyers', 'places', p -> 'places', 'via', p -> 'via', 'excluded', p -> 'excluded', 'paidUnits', p -> 'paidUnits'),
      p -> 'award' ->> 'quoteId', now() + (p -> 'award' ->> 'at')::bigint * interval '1 millisecond', (p -> 'award' ->> 'price')::integer, (p -> 'award' ->> 'units')::integer
    from jsonb_array_elements(s -> 'pools') with ordinality x (p, n);
  insert into app.makers (workspace_id, id, name, city, rating, orders)
    select ws, m ->> 'id', m ->> 'name', m ->> 'city', (m ->> 'rating')::numeric, (m ->> 'orders')::integer from jsonb_array_elements(s -> 'makers') m
    on conflict do nothing;
  insert into app.quotes (workspace_id, id, pool_id, maker_id, price, days, note, at, history)
    select ws, q ->> 'id', q ->> 'poolId', q ->> 'makerId', (q ->> 'price')::integer, (q ->> 'days')::integer, q ->> 'note', now() + (q ->> 'at')::bigint * interval '1 millisecond',
      (select jsonb_agg(jsonb_build_object('price', h -> 'price', 'at', app.ms(now()) + (h ->> 'at')::bigint) order by n) from jsonb_array_elements(q -> 'history') with ordinality y (h, n))
    from jsonb_array_elements(s -> 'quotes') q;
  insert into app.activity (workspace_id, pool_id, at, kind, text)
    select ws, a ->> 'poolId', now() + (a ->> 'at')::bigint * interval '1 millisecond', a ->> 'kind', a ->> 'text' from jsonb_array_elements(s -> 'activity') a;
end $$;

-- Does this sign-up count? The two rules are explained in src/data/risk.ts.
create function app.standing_for(seat app.seats, p app.pools, p_limit integer) returns text language sql stable set search_path = '' as $$
  select case
    when seat.via is null then 'unverified'
    when seat.phone_hash is not null and exists (
      select 1 from app.memberships m join app.seats s on s.workspace_id = m.workspace_id and s.user_id = m.user_id
      where m.workspace_id = p.workspace_id and m.pool_id = p.id and m.user_id <> seat.user_id and m.standing = 'verified' and s.phone_hash = seat.phone_hash) then 'repeated-phone'
    when jsonb_typeof(p.brief -> 'guide') = 'object' and p_limit < 0.5 * (
      select round((p.brief -> 'guide' ->> 'unit')::numeric + (p.brief -> 'guide' ->> 'setup')::numeric / max(a::numeric)) from jsonb_array_elements_text(p.brief -> 'guide' -> 'at') a) then 'limit-too-low'
    else 'verified' end
$$;

create function app.do_post_demand(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_text text := app.clean(args ->> 'text');
  v_request uuid := app.as_uuid(args ->> 'requestId');
  v_limit integer := app.whole(args, 'limit', 10, 200000, 'Enter the most you would pay per unit, from ₹10 to ₹2,00,000.');
  v_qty integer := app.whole(args, 'qty', 1, 5, 'Quantity must be 1 to 5.');
  v_id uuid;
begin
  if not seat.is_buyer then perform app.fail(403, 'You joined as a manufacturer, so you cannot post a demand.'); end if;
  if v_request is null then perform app.fail(422, 'The request has no id.'); end if;
  if length(v_text) < 3 then perform app.fail(422, 'Write what you want in a few words.'); end if;
  if length(v_text) > 160 then perform app.fail(422, 'Keep it under 160 characters.'); end if;
  if args ->> 'place' is null or args ->> 'place' not in ('VIT Vellore', 'VIT Chennai', 'VIT-AP', 'VIT Bhopal', 'Chennai', 'Bengaluru', 'Hyderabad', 'Pune', 'Delhi', 'Coimbatore') then perform app.fail(422, 'Pick a place from the list.'); end if;
  select d.id into v_id from app.demands d where d.workspace_id = seat.workspace_id and d.user_id = seat.user_id and d.request_id = v_request;
  if v_id is null then
    if (select count(*) from app.demands d where d.workspace_id = seat.workspace_id and d.user_id = seat.user_id) >= 40 then perform app.fail(429, 'That is enough demands for one session.'); end if;
    insert into app.demands (workspace_id, user_id, request_id, text, max_price, qty, place) values (seat.workspace_id, seat.user_id, v_request, v_text, v_limit, v_qty, args ->> 'place') returning id into v_id;
  end if;
  return jsonb_build_object('demandId', v_id);
end $$;

create function app.do_join(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  p app.pools := app.lock_pool(seat.workspace_id, args ->> 'poolId');
  d app.demands; m app.memberships; v_standing text; v_before bigint;
begin
  if not seat.is_buyer then perform app.fail(403, 'You joined as a manufacturer, so you cannot join a pool.'); end if;
  select * into d from app.demands x where x.id = app.as_uuid(args ->> 'demandId') and x.workspace_id = seat.workspace_id and x.user_id = seat.user_id;
  if not found then perform app.fail(404, 'Write your demand first.'); end if;
  select * into m from app.memberships x where x.workspace_id = seat.workspace_id and x.pool_id = p.id and x.user_id = seat.user_id;
  if found then
    if m.demand_id = d.id then return null; end if;      -- the same request again
    perform app.fail(409, 'You are already in this pool.');
  end if;
  if not app.is_open(p) then perform app.fail(409, 'This pool has closed.'); end if;
  v_standing := app.standing_for(seat, p, d.max_price);
  v_before := app.units_of(p);
  insert into app.memberships (workspace_id, pool_id, user_id, demand_id, qty, max_price, place, via, standing)
    values (seat.workspace_id, p.id, seat.user_id, d.id, d.qty, d.max_price, d.place, seat.via, v_standing);
  update app.demands set pool_id = p.id where id = d.id;
  if v_standing = 'verified' then
    perform app.note(seat.workspace_id, 'join', p.id, format('A verified buyer from %s joined %s with %s %s', d.place, p.brief ->> 'title', d.qty, p.brief ->> case when d.qty > 1 then 'units' else 'unit' end));
    if v_before < p.target and app.units_of(p) >= p.target then perform app.note(seat.workspace_id, 'pool', p.id, format('%s reached its target of %s', p.brief ->> 'title', p.target)); end if;
  else
    perform app.note(seat.workspace_id, 'flag', p.id, format('A sign-up from %s is listed but not counted: %s', d.place,
      case v_standing when 'unverified' then 'phone not confirmed' when 'repeated-phone' then 'same phone already in this pool' else 'price limit below half of the guide price' end));
  end if;
  return null;
end $$;

-- A simulated text message: the code goes back in the reply instead of to a phone.
create function app.do_send_code(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_phone text := regexp_replace(regexp_replace(coalesce(args ->> 'phone', ''), '[^0-9]', '', 'g'), '^91(?=[0-9]{10}$)', '');
  v_code text := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
begin
  if not seat.is_buyer then perform app.fail(403, 'You joined as a manufacturer, so there is nothing to confirm.'); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then perform app.fail(422, 'Enter a 10-digit Indian mobile number.'); end if;
  insert into app.phone_codes (workspace_id, user_id, code_hash, phone_hash, phone_end)
    values (seat.workspace_id, seat.user_id, app.keyed_hash('code:' || seat.user_id || ':' || v_code), app.keyed_hash('phone:' || seat.workspace_id || ':' || v_phone), right(v_phone, 2))
    on conflict (workspace_id, user_id) do update set code_hash = excluded.code_hash, phone_hash = excluded.phone_hash, phone_end = excluded.phone_end, expires_at = excluded.expires_at, tries = 0;
  return jsonb_build_object('code', v_code, 'end', right(v_phone, 2));
end $$;

-- Mark the person as confirmed, then count any sign-ups that were waiting for it.
create function app.confirm(seat app.seats, p_via text, p_hash bytea, p_end text) returns void language plpgsql set search_path = '' as $$
declare s app.seats; m app.memberships; p app.pools; v_standing text;
begin
  update app.seats x set via = coalesce(x.via, p_via), phone_hash = coalesce(p_hash, x.phone_hash), phone_end = coalesce(p_end, x.phone_end)
    where x.workspace_id = seat.workspace_id and x.user_id = seat.user_id returning * into s;
  for m in select * from app.memberships x where x.workspace_id = s.workspace_id and x.user_id = s.user_id and x.standing = 'unverified' order by x.pool_id loop
    p := app.lock_pool(s.workspace_id, m.pool_id);
    continue when not app.is_open(p);
    v_standing := app.standing_for(s, p, m.max_price);
    update app.memberships x set standing = v_standing, via = s.via where x.workspace_id = m.workspace_id and x.pool_id = m.pool_id and x.user_id = m.user_id;
    if v_standing = 'verified' then perform app.note(s.workspace_id, 'join', p.id, format('A sign-up from %s was verified and now counts in %s', m.place, p.brief ->> 'title')); end if;
  end loop;
end $$;

create function app.do_confirm_code(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare c app.phone_codes;
begin
  select * into c from app.phone_codes x where x.workspace_id = seat.workspace_id and x.user_id = seat.user_id for update;
  if not found or c.expires_at < now() then return jsonb_build_object('refuse', 'That code has expired. Ask for a new one.'); end if;
  if c.tries >= 5 then
    delete from app.phone_codes x where x.workspace_id = seat.workspace_id and x.user_id = seat.user_id;
    return jsonb_build_object('refuse', 'Too many tries. Ask for a new code.');
  end if;
  if c.code_hash is distinct from app.keyed_hash('code:' || seat.user_id || ':' || btrim(coalesce(args ->> 'code', ''))) then
    update app.phone_codes x set tries = x.tries + 1 where x.workspace_id = seat.workspace_id and x.user_id = seat.user_id;
    return jsonb_build_object('refuse', 'That code does not match. Check the message and try again.');
  end if;
  delete from app.phone_codes x where x.workspace_id = seat.workspace_id and x.user_id = seat.user_id;
  perform app.confirm(seat, 'otp', c.phone_hash, c.phone_end);
  return null;
end $$;

create function app.do_pay_deposit(seat app.seats) returns jsonb language plpgsql set search_path = '' as $$
begin
  if not seat.is_buyer then perform app.fail(403, 'You joined as a manufacturer, so there is nothing to confirm.'); end if;
  perform app.confirm(seat, 'deposit', null, null);
  return null;
end $$;

create function app.do_create_pool(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare d app.demands; v_id text; v_title text;
begin
  if not seat.is_buyer then perform app.fail(403, 'You joined as a manufacturer, so you cannot start a pool.'); end if;
  select * into d from app.demands x where x.id = app.as_uuid(args ->> 'demandId') and x.workspace_id = seat.workspace_id and x.user_id = seat.user_id for update;
  if not found then perform app.fail(404, 'Write your demand first.'); end if;
  if d.pool_id is not null then
    if exists (select 1 from app.pools p where p.workspace_id = seat.workspace_id and p.id = d.pool_id and p.created_by = seat.user_id) then return jsonb_build_object('poolId', d.pool_id); end if;
    perform app.fail(409, 'This demand is already in a pool.');
  end if;
  if (select count(*) from app.pools p where p.workspace_id = seat.workspace_id) >= 40 then perform app.fail(429, 'This session has enough pools.'); end if;
  v_title := btrim(split_part(regexp_replace(d.text, '[.;]', ',', 'g'), ',', 1));
  if length(v_title) > 56 then v_title := regexp_replace(left(v_title, 56), '\s+\S*$', '') || '…'; end if;
  v_id := 'pool-' || encode(extensions.gen_random_bytes(5), 'hex');
  insert into app.pools (workspace_id, id, position, brief, target, ceiling, opened_at, closes_at, base, created_by) values (seat.workspace_id, v_id, 1000, jsonb_build_object(
      'title', upper(left(v_title, 1)) || substr(v_title, 2), 'product', case when args ->> 'product' ~ '^[a-z][a-z -]{1,23}$' then args ->> 'product' else 'other' end,
      'category', 'New', 'icon', 'package', 'unit', 'unit', 'units', 'units', 'summary', 'Started from one demand. It needs more buyers before manufacturers can price it.', 'spec', '[]'::jsonb, 'guide', null),
    100, d.max_price, now(), now() + interval '14 days',
    '{"limits": [], "buyers": 0, "places": {}, "via": {"otp": 0, "deposit": 0}, "excluded": {"unverified": 0, "flagged": 0}, "paidUnits": 0}', seat.user_id);
  perform app.note(seat.workspace_id, 'pool', v_id, 'New pool: ' || upper(left(v_title, 1)) || substr(v_title, 2));
  perform app.do_join(seat, jsonb_build_object('poolId', v_id, 'demandId', d.id));
  return jsonb_build_object('poolId', v_id);
end $$;

-- Bids only improve: cheaper, and no slower than your last one.
create function app.place_bid(ws uuid, p app.pools, p_maker text, p_price integer, p_days integer, p_note text) returns void language plpgsql set search_path = '' as $$
declare mine app.quotes; v_name text := (select m.name from app.makers m where m.workspace_id = ws and m.id = p_maker);
begin
  if not app.is_open(p) then perform app.fail(409, 'Bidding has closed for this pool.'); end if;
  if app.all_in(p_price) > p.ceiling then
    perform app.fail(422, format('With the 5%% fee, %s becomes %s. The ceiling is %s, so bid %s or less.', app.inr(p_price), app.inr(app.all_in(p_price)), app.inr(p.ceiling), app.inr(p.ceiling * 100 / 105)));
  end if;
  select * into mine from app.quotes q where q.workspace_id = ws and q.pool_id = p.id and q.maker_id = p_maker;
  if found then
    if p_price = mine.price and p_days = mine.days then return; end if;     -- the same request again
    if p_price >= mine.price then perform app.fail(409, format('Bids only go down. Your current bid is %s.', app.inr(mine.price))); end if;
    if p_days > mine.days then perform app.fail(409, format('A new bid cannot be slower than your current %s days.', mine.days)); end if;
    update app.quotes q set price = p_price, days = p_days, note = coalesce(nullif(p_note, ''), q.note), at = now(), history = q.history || jsonb_build_object('price', p_price, 'at', app.ms(now()))
      where q.workspace_id = ws and q.id = mine.id;
    perform app.note(ws, 'quote', p.id, format('%s lowered its bid from %s to %s', v_name, app.inr(mine.price), app.inr(p_price)));
  else
    insert into app.quotes (workspace_id, id, pool_id, maker_id, price, days, note, history)
      values (ws, 'q-' || encode(extensions.gen_random_bytes(5), 'hex'), p.id, p_maker, p_price, p_days, p_note, jsonb_build_array(jsonb_build_object('price', p_price, 'at', app.ms(now()))));
    perform app.note(ws, 'quote', p.id, format('%s bid %s', v_name, app.inr(p_price)));
  end if;
end $$;

create function app.do_submit_quote(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare p app.pools;
begin
  if seat.maker_id is null then perform app.fail(403, 'You joined as a buyer. Only manufacturers can bid.'); end if;
  p := app.lock_pool(seat.workspace_id, args ->> 'poolId');
  perform app.place_bid(seat.workspace_id, p, seat.maker_id,
    app.whole(args, 'price', 1, 10000000, 'Enter a price in whole rupees.'), app.whole(args, 'days', 3, 60, 'Delivery must be 3 to 60 days.'), left(app.clean(args ->> 'note'), 120));
  return null;
end $$;

-- If a person leads, the simulated rival with the most room answers once, never below its own floor.
create function app.do_rival(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare p app.pools := app.lock_pool(seat.workspace_id, args ->> 'poolId'); r record;
begin
  if not app.is_open(p) or not exists (
    select 1 from app.ranked(seat.workspace_id, p.id) x join app.makers m on m.workspace_id = seat.workspace_id and m.id = x.maker_id
    where x.place = 1 and m.user_id is not null and x.at < now() - interval '2 seconds') then return null; end if;
  select q.maker_id, m.name, q.days, t.price into r
  from app.quotes q
  join app.makers m on m.workspace_id = q.workspace_id and m.id = q.maker_id and m.user_id is null
  cross join lateral (select ((select floors from app.seed) ->> (p.id || '/' || q.maker_id))::integer as floor) f
  cross join lateral generate_series(f.floor, q.price - 1) t (price)
  cross join lateral (select min(o.price) as price, min(o.days) as days from app.quotes o where o.workspace_id = q.workspace_id and o.pool_id = q.pool_id and o.id <> q.id) best
  where q.workspace_id = seat.workspace_id and q.pool_id = p.id and not exists (   -- nobody would still rank above this price
    select 1 from app.quotes o join app.makers om on om.workspace_id = o.workspace_id and om.id = o.maker_id
    cross join lateral (select least(t.price, best.price)::float8 as min_price, least(q.days, best.days)::float8 as min_days) lo
    cross join lateral (select
      0.65::float8 * (lo.min_price / o.price) + 0.2::float8 * (om.rating::float8 / 5) + 0.15::float8 * (lo.min_days / o.days) as theirs,
      0.65::float8 * (lo.min_price / t.price) + 0.2::float8 * (m.rating::float8 / 5) + 0.15::float8 * (lo.min_days / q.days) as ours) sc
    where o.workspace_id = q.workspace_id and o.pool_id = q.pool_id and o.id <> q.id
      and (sc.theirs > sc.ours or (sc.theirs = sc.ours and (o.price < t.price or (o.price = t.price and o.at < q.at)))))
  order by t.price desc, q.maker_id limit 1;
  if not found then return null; end if;
  perform app.place_bid(seat.workspace_id, p, r.maker_id, r.price, r.days, '');
  return jsonb_build_object('maker', r.name, 'price', r.price);
end $$;

create function app.do_award(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare p app.pools; w record; v_units bigint;
begin
  if not seat.is_admin then perform app.fail(403, 'Only the host of this session can accept a bid.'); end if;
  p := app.lock_pool(seat.workspace_id, args ->> 'poolId');
  if p.finished then perform app.fail(409, 'This pool has closed.'); end if;
  if p.award_price is not null then return null; end if;                    -- the same request again
  if not exists (select 1 from app.quotes q where q.workspace_id = p.workspace_id and q.pool_id = p.id) then perform app.fail(409, 'There are no bids to accept yet.'); end if;
  v_units := app.units_of(p);
  if v_units < p.target then perform app.fail(409, format('The pool has %s verified %s. It needs %s.', v_units, p.brief ->> 'units', p.target)); end if;
  select x.*, m.name into w from app.ranked(p.workspace_id, p.id) x join app.makers m on m.workspace_id = p.workspace_id and m.id = x.maker_id
    where app.units_at(p, x.price) >= p.target order by x.place limit 1;
  if not found then perform app.fail(409, format('No bid is low enough for %s buyers yet.', p.target)); end if;
  v_units := app.units_at(p, w.price);
  update app.pools x set award_quote = w.quote_id, award_at = now(), award_price = w.price, award_units = v_units where x.workspace_id = p.workspace_id and x.id = p.id;
  perform app.note(p.workspace_id, 'award', p.id, format('%s won %s at %s for %s %s', w.name, p.brief ->> 'title', app.inr(w.price), v_units, p.brief ->> 'units'));
  return null;
end $$;

-- Nothing in the request sets an amount. The price comes from the award, the fee from here.
create function app.do_pay(seat app.seats, args jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare p app.pools := app.lock_pool(seat.workspace_id, args ->> 'poolId'); m app.memberships;
begin
  select * into m from app.memberships x where x.workspace_id = p.workspace_id and x.pool_id = p.id and x.user_id = seat.user_id for update;
  if not found then perform app.fail(404, 'You are not in this pool.'); end if;
  if m.paid_at is not null then return app.receipt(m); end if;              -- the same request again
  if p.award_price is null then perform app.fail(409, 'No bid has been accepted yet, so nothing is due.'); end if;
  if m.standing <> 'verified' then perform app.fail(409, 'This sign-up was never verified, so it is not part of the order.'); end if;
  if least(m.max_price, p.ceiling) < app.all_in(p.award_price) then perform app.fail(409, 'The final price is above your limit. You owe nothing.'); end if;
  update app.memberships x set paid_at = now(), paid_price = p.award_price, paid_ref = 'DEMO-' || upper(encode(extensions.gen_random_bytes(3), 'hex'))
    where x.workspace_id = p.workspace_id and x.pool_id = p.id and x.user_id = seat.user_id returning * into m;
  perform app.note(p.workspace_id, 'pay', p.id, format('Simulated payment of %s, including a %s fee', app.inr(app.all_in(m.paid_price) * m.qty), app.inr(round(m.paid_price * 0.05, 2) * m.qty)));
  return app.receipt(m);
end $$;

-- Back to the start, for this workspace only. People stay connected.
create function app.do_reset(seat app.seats) returns jsonb language plpgsql set search_path = '' as $$
begin
  if not seat.is_admin then perform app.fail(403, 'Only the host of this session can reset it.'); end if;
  delete from app.demands where workspace_id = seat.workspace_id;
  delete from app.pools where workspace_id = seat.workspace_id;             -- takes bids and memberships with it
  delete from app.activity where workspace_id = seat.workspace_id;
  delete from app.phone_codes where workspace_id = seat.workspace_id;
  update app.seats set via = null, phone_hash = null, phone_end = null where workspace_id = seat.workspace_id;
  update app.workspaces set seeded_at = now() where id = seat.workspace_id;
  perform app.fill(seat.workspace_id);
  return null;
end $$;

-- ----------------------------------------------------------------- the doors

create function app.reply(ws uuid, result jsonb default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('state', app.state(s), 'result', result) from app.seats s where s.workspace_id = ws and s.user_id = (select auth.uid())
$$;

-- Every change goes through here: signed in, within the rate limit, holding a
-- seat, allowed by the rule. Then everyone in the workspace is told to refresh.
create function app.act(ws uuid, action text, args jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); seat app.seats; v_result jsonb; v_rev bigint;
begin
  if v_user is null then return app.refuse(401, 'Sign in first.'); end if;
  if not app.hit('act:' || v_user, 60, 60) or (action in ('send_code', 'confirm_code') and not app.hit('code:' || v_user, 12, 600)) then
    return app.refuse(429, 'Too many requests. Wait a minute and try again.');
  end if;
  if args is null or jsonb_typeof(args) <> 'object' or pg_column_size(args) > 4000 then return app.refuse(422, 'That request is not valid.'); end if;
  begin
    select s.* into seat from app.seats s join app.workspaces w on w.id = s.workspace_id where s.workspace_id = ws and s.user_id = v_user and w.expires_at > now();
    if not found then perform app.fail(403, 'This shared session has ended, or you are not part of it.'); end if;
    if action = 'post_demand' then v_result := app.do_post_demand(seat, args);
    elsif action = 'join' then v_result := app.do_join(seat, args);
    elsif action = 'send_code' then v_result := app.do_send_code(seat, args);
    elsif action = 'confirm_code' then v_result := app.do_confirm_code(seat, args);
    elsif action = 'pay_deposit' then v_result := app.do_pay_deposit(seat);
    elsif action = 'create_pool' then v_result := app.do_create_pool(seat, args);
    elsif action = 'submit_quote' then v_result := app.do_submit_quote(seat, args);
    elsif action = 'rival' then v_result := app.do_rival(seat, args);
    elsif action = 'award' then v_result := app.do_award(seat, args);
    elsif action = 'pay' then v_result := app.do_pay(seat, args);
    elsif action = 'reset' then v_result := app.do_reset(seat);
    else perform app.fail(404, 'Unknown action.');
    end if;
  exception when others then
    if sqlstate like 'DF___' then return app.refuse(right(sqlstate, 3)::integer, sqlerrm); end if;
    raise warning 'demandfirst: % failed with %', action, sqlstate;         -- no user input in the log
    return app.refuse(500, 'Something went wrong on the server. Nothing was changed.');
  end;
  if v_result ? 'refuse' then return app.refuse(422, v_result ->> 'refuse'); end if;
  if action not in ('send_code', 'post_demand') and not (action = 'rival' and v_result is null) then
    update app.workspaces w set rev = w.rev + 1 where w.id = ws returning w.rev into v_rev;
    perform realtime.send(jsonb_build_object('rev', v_rev), 'changed', 'ws:' || ws, true);
  end if;
  return app.reply(ws, v_result);
end $$;

create function app.read_state(ws uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return app.refuse(401, 'Sign in first.'); end if;
  if not app.hit('read:' || (select auth.uid()), 240, 60) then return app.refuse(429, 'Too many requests. Wait a minute and try again.'); end if;
  if not app.has_seat(ws) then return app.refuse(403, 'This shared session has ended, or you are not part of it.'); end if;
  return app.reply(ws);
end $$;

create function app.sweep() returns void language sql security definer set search_path = '' as $$
  delete from app.workspaces where expires_at < now();
  delete from app.rate_limits where starts_at < now() - interval '1 day';
  delete from auth.users where email like 'guest-%@guest.demandfirst.invalid' and created_at < now() - interval '2 days';
$$;

create function app.open_workspace() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); ws uuid;
begin
  if v_user is null then return app.refuse(401, 'Sign in first.'); end if;
  if not app.hit('open:' || v_user, 6, 3600) then return app.refuse(429, 'You have opened several sessions already. Try again in an hour.'); end if;
  delete from app.workspaces where expires_at < now();
  if (select count(*) from app.workspaces) >= 300 then return app.refuse(503, 'The demo server is full. The demo on this device still works.'); end if;
  insert into app.workspaces (host, buyer_code, maker_code) values (v_user, app.new_code(), app.new_code()) returning id into ws;
  perform app.fill(ws);
  insert into app.seats (workspace_id, user_id, is_admin, is_buyer, maker_id) values (ws, v_user, true, true, (select data ->> 'hostMaker' from app.seed));
  update app.makers m set user_id = v_user where m.workspace_id = ws and m.id = (select data ->> 'hostMaker' from app.seed);
  return app.reply(ws);
end $$;

-- A code from the host's screen gives a seat as a buyer or as a manufacturer, never as an admin.
create function app.enter_workspace(code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_code text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Za-z]', '', 'g')); w app.workspaces; v_maker text; g jsonb; v_rev bigint;
begin
  if v_user is null then return app.refuse(401, 'Sign in first.'); end if;
  if not app.hit('enter:' || v_user, 12, 300) then return app.refuse(429, 'Too many codes tried. Wait five minutes.'); end if;
  select * into w from app.workspaces x where v_code in (x.buyer_code, x.maker_code) and x.expires_at > now() for update;
  if not found then return app.refuse(404, 'That code does not match an open session. Ask the host for a new one.'); end if;
  if not exists (select 1 from app.seats s where s.workspace_id = w.id and s.user_id = v_user) then
    if (select count(*) from app.seats s where s.workspace_id = w.id) >= 80 then return app.refuse(409, 'This session is full.'); end if;
    if v_code = w.maker_code then                                           -- the next free guest factory
      select x.value into g from app.seed, jsonb_array_elements(data -> 'guestMakers') with ordinality x (value, n)
        where not exists (select 1 from app.makers m where m.workspace_id = w.id and m.id = x.value ->> 'id') order by x.n limit 1;
      if g is null then return app.refuse(409, 'Every guest factory is taken. Join as a buyer instead.'); end if;
      insert into app.makers (workspace_id, id, name, city, rating, orders, user_id) values (w.id, g ->> 'id', g ->> 'name', g ->> 'city', (g ->> 'rating')::numeric, (g ->> 'orders')::integer, v_user) returning id into v_maker;
    end if;
    insert into app.seats (workspace_id, user_id, is_buyer, maker_id) values (w.id, v_user, v_maker is null, v_maker);
    update app.workspaces x set rev = x.rev + 1 where x.id = w.id returning x.rev into v_rev;
    perform realtime.send(jsonb_build_object('rev', v_rev), 'changed', 'ws:' || w.id, true);
  end if;
  return app.reply(w.id);
end $$;

-- Called only by the guest-session function, before it makes a guest.
create function app.guest_allowed(ip text) returns boolean language sql volatile security definer set search_path = '' as $$
  select app.hit('guest:' || encode(app.keyed_hash('ip:' || coalesce(ip, '')), 'hex'), 60, 3600) and app.hit('guests', 600, 3600)
$$;

-- Thin public wrappers. They run with the caller's own rights.
create function public.open_workspace() returns jsonb language sql volatile security invoker set search_path = '' as $$ select app.open_workspace() $$;
create function public.enter_workspace(code text) returns jsonb language sql volatile security invoker set search_path = '' as $$ select app.enter_workspace(code) $$;
create function public.read_state(ws uuid) returns jsonb language sql volatile security invoker set search_path = '' as $$ select app.read_state(ws) $$;
create function public.act(ws uuid, action text, args jsonb default '{}') returns jsonb language sql volatile security invoker set search_path = '' as $$ select app.act(ws, action, args) $$;
create function public.guest_allowed(ip text) returns boolean language sql volatile security invoker set search_path = '' as $$ select app.guest_allowed(ip) $$;

revoke execute on all functions in schema app from public, anon, authenticated, service_role;
revoke execute on all functions in schema public from public, anon, authenticated, service_role;
grant execute on function public.open_workspace(), public.enter_workspace(text), public.read_state(uuid), public.act(uuid, text, jsonb) to authenticated;
grant execute on function app.open_workspace(), app.enter_workspace(text), app.read_state(uuid), app.act(uuid, text, jsonb), app.has_seat(uuid), app.can_listen(text) to authenticated;
grant execute on function public.guest_allowed(text), app.guest_allowed(text) to service_role;
