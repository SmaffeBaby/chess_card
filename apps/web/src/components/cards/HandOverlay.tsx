import { useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SUITS } from '@/constants/cards';
import type { HandView, PlayerColor, PlayingCard } from '@/types/training';

const descriptions = {
  '2': '2 хода', '3': '3 хода', '4': '4 хода',
  A: '2 хода', J: 'Ход / возврат', Q: 'Ход / возврат', K: 'Ход / возврат',
};

const effects = {
  '2': 'Два хода разными фигурами.',
  '3': 'Три хода разными фигурами.',
  '4': 'Четыре хода разными фигурами.',
  A: 'Два хода одной или разными фигурами.',
  J: 'Один ход или восстановление пешки, коня или слона.',
  Q: 'Один ход или восстановление фигуры, кроме ферзя и короля.',
  K: 'Один ход или возврат любой фигуры, кроме короля. Ферзя можно вернуть один раз за колоду.',
};

interface HandOverlayProps {
  hand: HandView;
  queenRestoreUsed: boolean;
  turn: PlayerColor;
  pending: boolean;
  error: string | null;
  onExchange: (cards: PlayingCard[]) => boolean;
  onPlay: (card: PlayingCard) => boolean;
  onHide: () => void;
}

export function HandOverlay({ hand, turn, queenRestoreUsed, pending, error, onExchange, onPlay, onHide }: HandOverlayProps) {
  const [exchanging, setExchanging] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const exchange = exchanging && hand.can_exchange;
  const selectedCard = hand.cards[selected[0]];

  function hint() {
    if (exchange) return `Выберите до двух карт · ${selected.length}/2`;
    if (selectedCard?.rank === 'K' && queenRestoreUsed) return 'Один ход или возврат пешки, коня, слона или ладьи. Ферзя уже вернули.';
    if (selectedCard) return effects[selectedCard.rank];
    if (hand.can_exchange) return 'Можно заменить до двух карт или сразу сыграть.';
    if (hand.count === 7) return 'Заменить карты снова можно после перемешивания вашей колоды.';
    return 'Сыграйте любую карту из руки.';
  }

  function select(index: number) {
    setSelected(current => {
      if (current.includes(index)) return current.filter(value => value !== index);
      if (!exchange) return [index];
      return current.length < 2 ? [...current, index] : current;
    });
  }

  return <section aria-label="Карты в руке" className="hand-overlay absolute inset-0 z-30 flex items-center justify-center overflow-hidden @min-[480px]:rounded-xl bg-[#12251d]/80 p-2 text-[#182b23] backdrop-blur-[2px] @min-[480px]:p-5">
    <div className="hand-window flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-white/50 bg-[#f5f4ee] p-2 shadow-2xl @min-[480px]:rounded-2xl @min-[480px]:p-5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-primary @min-[480px]:text-xs">{turn === 'white' ? 'Белые' : 'Чёрные'} · В руке · {hand.count}</p>
        <button type="button" title="Посмотреть доску" onClick={onHide} disabled={pending} className="flex items-center gap-1 min-h-9 rounded-md px-2 text-xs @min-[480px]:min-h-0 @min-[480px]:p-1 opacity-70 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary @min-[480px]:text-xs">Доска <ChevronDown size={14} /></button>
      </div>
      <h2 className="mt-1 shrink-0 text-base font-semibold leading-tight @min-[480px]:text-2xl">{exchange ? 'Какие карты заменить?' : hand.count === 7 ? 'Новая рука' : 'Выберите карту хода'}</h2>
      <p className="mt-1 shrink-0 text-[11px] leading-tight opacity-75 @min-[480px]:text-sm" aria-live="polite">{hint()}</p>
      <div className="my-1.5 flex min-h-0 flex-wrap justify-center gap-1.5 overflow-y-auto p-0.5 @min-[480px]:my-5 @min-[480px]:gap-2" role="group" aria-label="Выбор карты">
        {hand.cards.map((card, index) => {
          const suit = SUITS[card.suit];
          const active = selected.includes(index);
          return <button key={`${card.rank}-${card.suit}`} type="button" aria-pressed={active} aria-label={`${card.rank} ${suit.name}, ${descriptions[card.rank]}`} disabled={pending || (exchange && !active && selected.length >= 2)} onClick={() => select(index)}
            style={{ animationDelay: `${index * 45}ms` }} className={`hand-deal flex w-[calc((100%-1.125rem)/4)] flex-col items-center gap-1 rounded-lg text-center transition-transform focus-visible:outline-2 focus-visible:outline-primary @min-[480px]:w-[calc((100%-3rem)/7)] @min-[480px]:max-w-[65px] ${active ? '-translate-y-1' : 'hover:-translate-y-0.5'} disabled:cursor-default`}>
            <span className={`relative flex aspect-[10/11] w-full @min-[480px]:aspect-[7/9] items-center justify-center rounded-lg border-2 bg-white shadow-sm ${active ? 'border-primary ring-2 ring-primary/40' : 'border-border'} ${suit.red ? 'text-[#b43f43]' : 'text-[#182b23]'}`}>
              <span className="absolute left-1 top-0.5 text-xs font-bold @min-[480px]:text-base">{card.rank}</span>
              <span aria-hidden="true" className="text-2xl @min-[480px]:text-4xl">{suit.symbol}</span>
              <span aria-hidden="true" className="absolute bottom-0.5 right-1 rotate-180 text-xs font-bold @min-[480px]:text-base">{card.rank}</span>
              {active && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-white"><Check size={11} /></span>}
            </span>
            <span className="hidden text-[10px] leading-tight opacity-75 @min-[480px]:block">{descriptions[card.rank]}</span>
          </button>;
        })}
      </div>
      {error && <p role="alert" className="mb-1 text-xs text-[#a32626]">{error}</p>}
      <div className="flex shrink-0 flex-wrap gap-1.5 @min-[480px]:gap-2">
        {hand.can_exchange && <Button variant="outline" size="sm" disabled={pending} onClick={() => { setExchanging(!exchange); setSelected([]); }} className="h-11 flex-1 px-2 text-xs @min-[480px]:h-8 @min-[480px]:text-sm"><ArrowLeftRight size={14} />{exchange ? 'Отмена' : 'Заменить'}</Button>}
        <Button size="sm" className="h-11 flex-1 px-2 text-xs @min-[480px]:h-8 @min-[480px]:text-sm" disabled={pending || selected.length === 0} onClick={() => {
          if (exchange) onExchange(selected.map(index => hand.cards[index]));
          else if (selectedCard) onPlay(selectedCard);
        }}>{pending ? 'Подождите…' : exchange ? `Заменить (${selected.length})` : 'Сыграть карту'}</Button>
      </div>
    </div>
  </section>;
}
