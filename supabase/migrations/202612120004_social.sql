begin;
alter table public.profiles add column avatar_path text;
alter table public.profiles add constraint avatar_in_own_folder
  check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[0-9a-f-]{36}$'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']);

create policy "users upload own avatar" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users view own avatar objects" on storage.objects for select to authenticated
using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);
create policy "users delete own avatar" on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create unique index friendships_unique_pair on public.friendships
  (least(sender_id, recipient_id), greatest(sender_id, recipient_id));
create index friendships_recipient on public.friendships(recipient_id);
create index friendships_sender on public.friendships(sender_id);
alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;
grant select on public.friendships to authenticated;
create policy "participants read their friendships" on public.friendships for select to authenticated
using ((select auth.uid()) in (sender_id, recipient_id));

create function public.request_friend(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or target is null or auth.uid() = target then
    raise exception 'Invalid friend request';
  end if;
  insert into public.friendships(sender_id, recipient_id) values (auth.uid(), target)
    on conflict do nothing;
end;
$$;

create function public.respond_to_friend(request_id uuid, accept_request boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if accept_request then
    update public.friendships set accepted = true
    where id = request_id and recipient_id = auth.uid() and not accepted;
  else
    delete from public.friendships
    where id = request_id and recipient_id = auth.uid() and not accepted;
  end if;
  if not found then raise exception 'Friend request unavailable'; end if;
end;
$$;
revoke all on function public.request_friend(uuid), public.respond_to_friend(uuid, boolean) from public, anon, authenticated;
grant execute on function public.request_friend(uuid), public.respond_to_friend(uuid, boolean) to authenticated;
commit;
