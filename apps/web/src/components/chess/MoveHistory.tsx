import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { SUITS } from '@/constants/cards';
import type { HistoryEntry } from '@/types/training';

interface MoveHistoryProps {
  entries: HistoryEntry[];
  currentIndex: number;
  lastIndex: number;
  reviewing: boolean;
  disabled: boolean;
  onSelect: (index: number) => void;
  onReturn: () => void;
}

export function MoveHistory({ entries, currentIndex, lastIndex, reviewing, disabled, onSelect, onReturn }: MoveHistoryProps) {
  const active = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const container = list.current;
    const button = active.current;
    if (!container || !button) return;
    if (button.offsetTop < container.scrollTop) container.scrollTop = button.offsetTop;
    else if (button.offsetTop + button.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = button.offsetTop + button.offsetHeight - container.clientHeight;
    }
  }, [currentIndex]);
  const groups: { draw: HistoryEntry; steps: HistoryEntry[]; number: number }[] = [];
  let cardNumber = 0;
  for (const entry of entries) {
    if (entry.kind === 'draw' || !entry.card) {
      if (entry.kind === 'draw') cardNumber++;
      groups.push({ draw: entry, steps: [], number: cardNumber });
    }
    else groups.at(-1)?.steps.push(entry);
  }
  return <section aria-label="История ходов" className="mb-4 rounded-2xl border border-border bg-white/40 p-5">
    <h2 className="text-lg font-semibold">История ходов</h2>
    {!entries.length ? <p className="mt-3 text-sm opacity-50">Пока нет ходов</p> : <>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs opacity-70">
        <span>{reviewing ? 'Просмотр истории' : 'Текущая позиция'}</span>
        <span>Шаг {currentIndex} из {lastIndex}</span>
      </div>
      <div ref={list} className="relative mt-3 max-h-64 space-y-3 overflow-y-auto pr-1">
        <button type="button" disabled={disabled} onClick={() => onSelect(0)} aria-current={currentIndex === 0 ? 'step' : undefined} className={`w-full rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50 ${currentIndex === 0 ? 'border-primary bg-muted' : 'border-border hover:bg-muted'}`}>
          Начальная позиция
        </button>
        {groups.map(group => {
          const card = group.draw.card;
          const suit = card ? SUITS[card.suit] : null;
          const rows = [group.draw, ...group.steps];
          return <div key={group.draw.index} className="space-y-1">
            {rows.map(entry => {
              const selected = currentIndex === entry.index;
              const future = entry.index > currentIndex;
              return <button key={entry.index} ref={selected ? active : undefined} type="button" disabled={disabled} onClick={() => onSelect(entry.index)} aria-current={selected ? 'step' : undefined}
                className={`block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:opacity-50 ${selected ? 'border-primary bg-muted' : 'border-transparent hover:bg-muted'} ${future ? 'opacity-50' : ''}`}>
                {entry.kind === 'draw' && card && suit ? <span className="flex items-center justify-between gap-2 font-medium">
                  <span>{group.number}. {entry.player === 'white' ? 'Белые' : 'Чёрные'}</span>
                  <span aria-label={`${card.rank} ${suit.name}`} className={suit.red ? 'text-[#b43f43]' : ''}>{card.rank} {suit.symbol}</span>
                </span> : entry.kind === 'redraw' && entry.card ? <span className="flex items-center justify-between gap-2 pl-2">
                  <span>{entry.label}</span>
                  <span aria-label={`${entry.card.rank} ${SUITS[entry.card.suit].name}`} className={SUITS[entry.card.suit].red ? 'text-[#b43f43]' : ''}>{entry.card.rank} {SUITS[entry.card.suit].symbol}</span>
                </span> : <span className={entry.card ? "block pl-2" : "block"}>{entry.kind === 'move' && !entry.card && <span className="mr-2 font-medium opacity-70">{Math.ceil(entry.index / 2)}{entry.player === 'white' ? '.' : '…'}</span>}{entry.label}{entry.forfeited_moves > 0 && <span className="mt-1 block text-xs text-[#a32626]">Сгорело ходов: {entry.forfeited_moves}</span>}</span>}
              </button>;
            })}
          </div>;
        })}
      </div>
    </>}
    {reviewing && <Button variant="outline" size="sm" disabled={disabled} className="mt-3 w-full" onClick={onReturn}>К последней позиции</Button>}
  </section>;
}
