import { SUITS } from '@/constants/cards';
import type { PlayingCard as Card } from '@/types/training';

export function PlayingCard({ card, small = false }: { card: Card; small?: boolean }) {
  const suit = SUITS[card.suit];
  return <div aria-label={`${card.rank} ${suit.name}`} className={`relative flex shrink-0 flex-col items-center justify-center rounded-xl border border-border bg-white shadow-sm ${suit.red ? 'text-[#b43f43]' : 'text-foreground'} ${small ? 'h-20 w-14' : 'h-40 w-28'}`}>
    <span className={`absolute left-2 top-1 font-semibold ${small ? 'text-sm' : 'text-xl'}`}>{card.rank}</span>
    <span aria-hidden="true" className={small ? 'text-3xl' : 'text-6xl'}>{suit.symbol}</span>
    <span aria-hidden="true" className={`absolute bottom-1 right-2 rotate-180 font-semibold ${small ? 'text-sm' : 'text-xl'}`}>{card.rank}</span>
  </div>;
}
