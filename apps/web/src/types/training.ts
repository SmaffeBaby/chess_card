import type { RoomState } from '@/types/rooms';
export type CardRank = '2' | '3' | '4' | 'J' | 'Q' | 'K' | 'A';
export type CardSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type PlayingCard = { rank: CardRank; suit: CardSuit };
export type GameMode = '28card' | '7hands' | 'classic';
export type PlayerColor = 'white' | 'black';
export type DiscardedCard = { card: PlayingCard; player: PlayerColor };
export type DeckView = { deck_remaining: number; discard_count: number; last_discard: PlayingCard | null; shuffle_count: number; remaining_cards: PlayingCard[] };
export type PlayerDecks = Record<PlayerColor, DeckView>;
export type HandView = { cards: PlayingCard[]; count: number; can_exchange: boolean };
export type PlayerHands = Record<PlayerColor, HandView>;
export type RestoreOption = { role: string; square: string; piece: string };
export type TacticalMove = { uci: string; kind: 'mate' | 'check' | 'capture' | 'escape'; capture: string | null; recapturable: boolean };

export type HistoryEntry = {
  index: number;
  player: PlayerColor;
  card: PlayingCard | null;
  kind: 'draw' | 'redraw' | 'exchange_hand' | 'move' | 'restore' | 'resign' | 'end_series';
  label: string;
  from: string | null;
  to: string | null;
  forfeited_moves: number;
};

export type TrainingCommand =
  | { type: 'move'; uci: string; confirm_check?: boolean }
  | { type: 'request_takeback' | 'cancel_takeback' }
  | { type: 'respond_takeback'; accept: boolean }
  | { type: 'seek'; index: number }
  | { type: 'play_hand_card'; card: PlayingCard }
  | { type: 'exchange_hand'; cards: PlayingCard[] }
  | { type: 'restore'; role: string; square: string }
  | { type: 'draw_card' | 'redraw_card' | 'end_series' | 'undo' | 'redo' | 'reset' | 'resign' | 'ping' };

export type PieceStats = {
  start_square: string;
  initial_piece: string;
  piece: string;
  square: string | null;
  moves: number;
  kills: number;
  streak: number;
  deaths: number;
  captured_value: number;
  pawn_distance: number;
  checkmate: boolean;
};

export type CaptureEvent = {
  index: number;
  piece: string;
  square: string;
  kills: number;
  streak: number;
  first_blood: boolean;
};

export type CardPerformance = { rank: CardRank; plays: number; points: number };
export type SideStats = { checks: number; captures: number; restored: number; cards: CardPerformance[] };
export type PlayerComparison = Record<PlayerColor, SideStats>;
export type SectorPressure = Record<PlayerColor, number>;
export type BoardPressure = {
  samples: number;
  queenside: SectorPressure;
  center: SectorPressure;
  kingside: SectorPressure;
};

export type ClassicStats = {
  pieces: PieceStats[];
  material: { index: number; balance: number }[];
  last_capture: CaptureEvent | null;
  comparison: PlayerComparison;
  pressure: BoardPressure;
};

export type TrainingPosition = {
  type: 'position';
  mode: GameMode;
  room?: RoomState;
  fen: string;
  legal_moves: string[];
  can_undo: boolean;
  can_redo: boolean;
  active_card: PlayingCard | null;
  moves_remaining: number;
  deck_remaining: number;
  discard_count: number;
  last_discard: PlayingCard | null;
  shuffle_count: number;
  can_draw: boolean;
  in_check: boolean;
  restore_options: RestoreOption[];
  queen_restore_used: boolean;
  outcome: string | null;
  danger_moves: string[];
  checked_king: string | null;
  remaining_cards: PlayingCard[];
  discarded_cards: DiscardedCard[];
  player_decks: PlayerDecks | null;
  player_hands: PlayerHands | null;
  can_end_series: boolean;
  can_redraw: boolean;
  redraws_used: Record<PlayerColor, boolean> | null;
  moved_squares: string[];
  captured_pieces: string[];
  capture_moves: string[];
  tactical_moves: TacticalMove[];
  history: HistoryEntry[];
  history_index: number;
  history_length: number;
  classic_stats: ClassicStats | null;
};

export type CheckConfirmation = { type: 'check_confirmation'; uci: string; forfeited_moves: number; reason?: 'check' | 'capture' };
export type TrainingMessage =
  | TrainingPosition
  | CheckConfirmation
  | { type: 'error'; message: string }
  | { type: 'pong' };
