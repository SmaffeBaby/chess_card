begin;
create table public.opening_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opening_name text not null check (char_length(opening_name) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, opening_name)
);
alter table public.opening_favorites enable row level security;
revoke all on public.opening_favorites from public, anon, authenticated;
grant select, insert, delete on public.opening_favorites to authenticated;
create policy "users read own opening favorites" on public.opening_favorites for select to authenticated
using ((select auth.uid()) = user_id);
create policy "users add own opening favorites" on public.opening_favorites for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "users delete own opening favorites" on public.opening_favorites for delete to authenticated
using ((select auth.uid()) = user_id);
commit;
