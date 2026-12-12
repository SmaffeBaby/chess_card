import type { PlayingCard } from '@/types/training';
import { CARD_RANKS, CARD_SUITS } from '@/constants/cards';

export type CardSort = 'suit' | 'rank' | 'discard';

export function sortCardEntries<T extends { card: PlayingCard }>(entries: T[], sortBy: CardSort, descending: boolean): T[] {
  const sorted = [...entries];
  if (sortBy !== 'discard') {
    sorted.sort((a, b) => {
      const rank = CARD_RANKS.indexOf(a.card.rank) - CARD_RANKS.indexOf(b.card.rank);
      const suit = CARD_SUITS.indexOf(a.card.suit) - CARD_SUITS.indexOf(b.card.suit);
      return sortBy === 'rank' ? rank || suit : suit || rank;
    });
  }
  return descending ? sorted.reverse() : sorted;
}
