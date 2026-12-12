import type { CardSuit } from '@/types/training';

export const SUITS: Record<CardSuit, { symbol: string; name: string; red: boolean }> = {
  hearts: { symbol: '♥', name: 'черви', red: true },
  diamonds: { symbol: '♦', name: 'бубны', red: true },
  clubs: { symbol: '♣', name: 'трефы', red: false },
  spades: { symbol: '♠', name: 'пики', red: false },
};
export const PIECE_NAMES: Record<string, string> = { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь' };
export const PIECE_SYMBOLS: Record<string, string> = { wP: '♙', wN: '♘', wB: '♗', wR: '♖', wQ: '♕', bP: '♟', bN: '♞', bB: '♝', bR: '♜', bQ: '♛' };
