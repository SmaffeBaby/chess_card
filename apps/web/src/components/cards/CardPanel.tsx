import { useState } from 'react';
import { CardCollectionDialog } from '@/components/cards/CardCollectionDialog';
import { Button } from '@/components/ui/button';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { PIECE_NAMES, PIECE_SYMBOLS } from '@/constants/cards';
import type { TrainingPosition } from '@/types/training';

interface CardPanelProps {
  position: TrainingPosition;
  disabled: boolean;
  onDraw: () => void;
  onRestore: (role: string, square: string) => void;
}

export function CardPanel({ position: p, disabled, onDraw, onRestore }: CardPanelProps) {
  const [collection, setCollection] = useState<'deck' | 'discard' | null>(null);
  const faceCard = p.active_card && ['J', 'Q', 'K'].includes(p.active_card.rank);
  return <aside aria-label="Игральные карты" className="space-y-3 rounded-2xl border border-border bg-white/40 p-4 sm:space-y-5 sm:p-5">
    <div>
      <h2 className="text-lg font-semibold">Карта хода</h2>
      <p className="mt-1 text-sm opacity-70">{p.outcome ? p.outcome : p.in_check ? 'Шах — защитите короля' : p.can_draw ? 'Начните ход с колоды' : `Осталось ходов: ${p.moves_remaining}`}</p>
    </div>
    {p.active_card && <div className="flex justify-center"><PlayingCard card={p.active_card} responsive /></div>}
    <div className="flex items-start justify-center gap-5 sm:gap-8">
      <button type="button" aria-label="Посмотреть карты в колоде" onClick={() => setCollection('deck')} className="group flex flex-col items-center gap-2 rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-xs">Колода · {p.deck_remaining}</span>
        <span aria-hidden="true" className="flex h-20 w-14 items-center justify-center rounded-xl border-4 border-white bg-[#243c30] text-3xl text-[#e9e9d8] shadow-sm outline outline-1 outline-border transition-transform group-hover:-translate-y-1">♠</span>
      </button>
      <button type="button" aria-label="Посмотреть биту" onClick={() => setCollection('discard')} className="group flex flex-col items-center gap-2 rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-xs">Бита · {p.discard_count}</span>
        <span className="transition-transform group-hover:-translate-y-1">
          {p.last_discard ? <PlayingCard card={p.last_discard} small /> : <span aria-hidden="true" className="flex h-20 w-14 items-center justify-center rounded-xl border border-dashed border-border text-sm opacity-50">—</span>}
        </span>
      </button>
    </div>
    {p.shuffle_count > 0 && <p className="text-center text-xs opacity-60">Перемешиваний: {p.shuffle_count}</p>}
    {p.can_draw && <Button className="h-11 w-full" disabled={disabled} onClick={onDraw}>Вытянуть карту</Button>}
    {p.active_card && <div className="rounded-xl bg-muted p-3 text-sm">
      {faceCard ? 'Сделайте один ход или восстановите потерянную фигуру.' : `Сделайте ход фигурами. Осталось действий: ${p.moves_remaining}.`}
      {p.active_card.rank === 'J' || p.active_card.rank === 'Q' ? <p className="mt-1 opacity-70">Ферзя можно восстановить только картой K.</p> : null}
    </div>}
    {faceCard && <div>
      <h3 className="mb-2 text-sm font-semibold">Восстановить фигуру</h3>
      {p.restore_options.length ? <div className="grid grid-cols-2 gap-2">
        {p.restore_options.map(option => <Button key={`${option.role}-${option.square}`} variant="outline" size="sm" className="h-11 px-2 sm:h-8" disabled={disabled} onClick={() => onRestore(option.role, option.square)}>
          <span aria-hidden="true" className="text-xl">{PIECE_SYMBOLS[option.piece]}</span>{PIECE_NAMES[option.role]} · {option.square}
        </Button>)}
      </div> : <p className="text-sm opacity-65">Нет потерянных фигур, которые можно безопасно вернуть на свободную исходную клетку.</p>}
    </div>}
    <details className="border-t border-border pt-3 text-sm">
      <summary className="cursor-pointer font-medium">Правила карт</summary>
      <ul className="mt-3 list-disc space-y-2 pl-4 opacity-75">
        <li>2, 3, 4 — столько ходов любыми своими фигурами. A — один ход.</li>
        <li>J и Q — один ход или восстановление потерянной фигуры, кроме ферзя. K разрешает вернуть и ферзя.</li>
        <li>Восстановление завершает карту. При шахе оно разрешено, только если защищает короля.</li>
        <li>Шах сопернику завершает серию. Перед сгоранием оставшихся ходов появится подтверждение.</li>
        <li>Разыгранные карты уходят в биту. Когда колода опустеет, бита перемешается.</li>
      </ul>
    </details>
    {collection && <CardCollectionDialog mode={collection} remainingCards={p.remaining_cards} activeCard={p.active_card} discardedCards={p.discarded_cards} onClose={() => setCollection(null)} />}
  </aside>;
}
