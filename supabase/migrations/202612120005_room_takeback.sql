begin;
alter table chess_private.friend_games
  add column takeback_requested_by text check (takeback_requested_by in ('white', 'black'));
commit;
