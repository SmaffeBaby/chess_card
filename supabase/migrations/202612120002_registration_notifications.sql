begin;
create schema if not exists chess_private;
revoke all on schema chess_private from public, anon, authenticated;
create table chess_private.registration_notifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  sent_at timestamptz
);
revoke all on chess_private.registration_notifications from public, anon, authenticated;

create function chess_private.on_registration_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare nickname text;
begin
  if new.email_confirmed_at is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.email_confirmed_at is not null then return new; end if;
  end if;
  nickname := coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 40), ''), 'Игрок');
  insert into public.profiles(id, display_name) values(new.id, nickname) on conflict (id) do nothing;
  insert into chess_private.registration_notifications(user_id, email, display_name)
    values(new.id, new.email, nickname) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function chess_private.on_registration_confirmed() from public, anon, authenticated;
create trigger chess_registration_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function chess_private.on_registration_confirmed();
commit;
