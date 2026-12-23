-- Every Supabase project has a public sign-up endpoint. Here only app.new_guest()
-- may create an account, so nobody can store an email address in this project.
-- To undo: drop trigger only_guests on auth.users;

create function app.only_guests() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'supabase_auth_admin' then       -- the account the sign-up endpoint writes with
    raise exception using errcode = '42501', message = 'Sign-ups are closed. Join with a session code.';
  end if;
  return new;
end $$;
revoke execute on function app.only_guests() from public, anon, authenticated, service_role;
create trigger only_guests before insert on auth.users for each row execute function app.only_guests();
