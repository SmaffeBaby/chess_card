import type { GameMode, PlayerColor } from '@/types/training';
export type ColorChoice = PlayerColor | 'random';
export type RoomInfo = {
  id: string;
  mode: GameMode;
  your_color: PlayerColor | null;
  white_name: string | null;
  black_name: string | null;
  waiting: boolean;
  finished: boolean;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string | null;
  timing_estimated: boolean;
  revision: number;
};
export type RoomState = RoomInfo & { can_act: boolean; reviewing: boolean; can_request_takeback: boolean; takeback_requested_by: PlayerColor | null };
