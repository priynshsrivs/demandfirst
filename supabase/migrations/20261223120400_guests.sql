-- Guest accounts, made by the database itself, so no admin key exists outside it.
-- A guest is a random id with a random password: no name, no email address that
-- works, no phone. The browser signs in with it once and forgets it.

drop function public.guest_allowed(text);
drop function app.guest_allowed(text);

create function app.new_guest() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  -- Set by the platform's edge, so a caller cannot choose it. Only a keyed hash is kept, for an hour's count.
  v_ip text := coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', 'unknown');
  v_id uuid := gen_random_uuid();
  v_email text := 'guest-' || gen_random_uuid() || '@guest.demandfirst.invalid';
  v_password text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not app.hit('guest:' || encode(app.keyed_hash('ip:' || v_ip), 'hex'), 60, 3600) or not app.hit('guests', 600, 3600) then
    return app.refuse(429, 'Too many people joined from this network in the last hour. Try again later.');
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, extensions.crypt(v_password, extensions.gen_salt('bf', 6)), now(),
      '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  return jsonb_build_object('email', v_email, 'password', v_password);
end $$;

create function public.new_guest() returns jsonb language sql volatile security invoker set search_path = '' as $$ select app.new_guest() $$;

revoke execute on function app.new_guest(), public.new_guest() from public, anon, authenticated, service_role;
grant usage on schema app to anon;
grant execute on function app.new_guest(), public.new_guest() to anon;
revoke usage on schema app from service_role;
