begin;
alter table chess_private.friend_games
  add column started_at timestamptz,
  add column finished_at timestamptz;
-- Older games have no recorded acceptance time; the profile marks their duration as estimated.
update chess_private.friend_games set finished_at = updated_at where finished;
create index friend_games_waiting_expiry on chess_private.friend_games(created_at)
  where not finished and (white_id is null or black_id is null);
create index friend_games_abandoned_expiry on chess_private.friend_games(updated_at)
  where not finished and white_id is not null and black_id is not null;
create index friend_games_white_history on chess_private.friend_games(white_id, finished_at desc) where finished;
create index friend_games_black_history on chess_private.friend_games(black_id, finished_at desc) where finished;
commit;
