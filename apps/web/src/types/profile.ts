import type { GameMode, PlayerColor } from '@/types/training';
export type ResultKind = 'win' | 'loss' | 'draw';
export type ProfileTotals = { games: number; wins: number; losses: number; draws: number; seconds: number; estimated_games: number; moves: number; captures: number; deaths: number; restored: number; checks: number; opponent_checks: number; rampages: number; shuffles: number };
export type ProfilePiece = { moves: number; kills: number; deaths: number; appearances: number };
export type ModeRecord = { totals: ProfileTotals; pieces: Record<string, ProfilePiece>; cards: Record<string, number> };
export type ProfileSector = { player: number; opponents: number };
export type ProfileMatch = { id: string; mode: GameMode; opponent: string; color: PlayerColor; result: ResultKind; outcome: string; started_at: string | null; finished_at: string | null; duration_seconds: number | null; timing_estimated: boolean; moves: number; shuffles: number };
export type ProfileStats = { totals: ProfileTotals; modes: Record<GameMode, ModeRecord>; pieces: Record<string, ProfilePiece>; cards: Record<string, number>; pressure: { samples: number; queenside: ProfileSector; center: ProfileSector; kingside: ProfileSector }; best_kills: { room_id: string; mode: GameMode; piece: string; start_square: string; kills: number } | null; history: ProfileMatch[] };
