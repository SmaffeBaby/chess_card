begin;
create table chess_private.friend_games (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  white_id uuid references auth.users(id) on delete cascade,
  black_id uuid references auth.users(id) on delete cascade,
  state jsonb not null,
  revision bigint not null default 0,
  finished boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (white_id is null or black_id is null or white_id <> black_id),
  check (creator_id = white_id or creator_id = black_id)
);
revoke all on chess_private.friend_games from public, anon, authenticated;
create index friend_games_white_active on chess_private.friend_games(white_id, updated_at desc) where not finished;
create index friend_games_black_active on chess_private.friend_games(black_id, updated_at desc) where not finished;
commit;
