-- A request may only set what its action needs. Before this, an extra field such
-- as a price on a payment was ignored; refusing it leaves no doubt.
create function app.fields(action text) returns text[] language sql immutable set search_path = '' as $$
  select case action
    when 'post_demand' then array['text', 'limit', 'qty', 'place', 'requestId']
    when 'send_code' then array['phone']
    when 'confirm_code' then array['code']
    when 'join' then array['poolId', 'demandId']
    when 'create_pool' then array['demandId', 'product']
    when 'submit_quote' then array['poolId', 'price', 'days', 'note']
    when 'rival' then array['poolId']
    when 'award' then array['poolId']
    when 'pay' then array['poolId']
    when 'pay_deposit' then array[]::text[]
    when 'reset' then array[]::text[]
  end -- null for an unknown action, which app.act answers with 404
$$;
revoke execute on function app.fields(text) from public, anon, authenticated, service_role;

create or replace function app.act(ws uuid, action text, args jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    if exists (select 1 from jsonb_object_keys(args) k where k <> all (app.fields(action))) then
      perform app.fail(422, 'That request sets something it may not. The server works out prices, fees and seats itself.');
    end if;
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
