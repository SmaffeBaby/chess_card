import { SUITS } from '@/constants/cards';
import type { PlayingCard as Card } from '@/types/training';

export function PlayingCard({ card, small = false, responsive = false }: { card: Card; small?: boolean; responsive?: boolean }) {
  const suit = SUITS[card.suit];
  const size = small
    ? responsive ? 'aspect-[7/10] w-full max-w-14' : 'h-20 w-14'
    : responsive ? 'h-28 w-20 sm:h-40 sm:w-28' : 'h-40 w-28';
  const rankSize = small ? 'text-[10px] sm:text-sm' : 'text-base sm:text-xl';
  return <div aria-label={`${card.rank} ${suit.name}`} className={`relative flex shrink-0 flex-col items-center justify-center rounded-xl border border-border bg-white shadow-sm ${suit.red ? 'text-[#b43f43]' : 'text-foreground'} ${size}`}>
    <span className={`absolute left-1 top-0.5 font-semibold sm:left-2 sm:top-1 ${rankSize}`}>{card.rank}</span>
    <span aria-hidden="true" className={small ? 'text-lg sm:text-3xl' : 'text-4xl sm:text-6xl'}>{suit.symbol}</span>
    <span aria-hidden="true" className={`absolute bottom-0.5 right-1 rotate-180 font-semibold sm:bottom-1 sm:right-2 ${rankSize}`}>{card.rank}</span>
  </div>;
}
