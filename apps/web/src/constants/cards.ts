import type { CardRank, CardSuit, PlayingCard } from '@/types/training';

export const CARD_RANKS: CardRank[] = ['2', '3', '4', 'J', 'Q', 'K', 'A'];
export const CARD_SUITS: CardSuit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const ALL_CARDS: PlayingCard[] = CARD_SUITS.flatMap(suit => CARD_RANKS.map(rank => ({ rank, suit })));

export const SUITS: Record<CardSuit, { symbol: string; name: string; red: boolean }> = {
  hearts: { symbol: '♥', name: 'черви', red: true },
  diamonds: { symbol: '♦', name: 'бубны', red: true },
  clubs: { symbol: '♣', name: 'трефы', red: false },
  spades: { symbol: '♠', name: 'пики', red: false },
};
export const PIECE_NAMES: Record<string, string> = { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь' };
export const PIECE_SYMBOLS: Record<string, string> = { wP: '♙', wN: '♘', wB: '♗', wR: '♖', wQ: '♕', bP: '♟', bN: '♞', bB: '♝', bR: '♜', bQ: '♛' };
