import { ArrowLeftRight, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SUITS } from '@/constants/cards';
import type { TrainingPosition } from '@/types/training';

export function MobileCardControls({ position, disabled, showHand, canChooseHand, onDraw, onShowHand, onRedraw, onEndSeries }: {
  position: TrainingPosition;
  disabled: boolean;
  showHand: boolean;
  canChooseHand: boolean;
  onDraw: () => void;
  onShowHand: () => void;
  onRedraw: () => void;
  onEndSeries: () => void;
}) {
  const card = position.active_card;
  const handMode = position.mode === '7hands';
  if (position.outcome || showHand) return null;
  const suit = card && SUITS[card.suit];
  const turn = position.fen.split(' ')[1] === 'w' ? 'white' : 'black';
  const handCount = position.player_hands?.[turn].count;

  return <div className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white/75 p-1.5 lg:hidden" aria-label="Действия с картами">
    {card && suit ? <>
      <span aria-label={`${card.rank} ${suit.name}`} className={`grid h-10 w-9 shrink-0 place-items-center rounded-lg border border-border bg-white text-lg font-bold ${suit.red ? 'text-[#b43f43]' : 'text-foreground'}`}>
        {card.rank}{suit.symbol}
      </span>
      <span className="min-w-0 flex-1 text-xs font-medium">Ходов осталось <strong className="block text-sm tabular-nums">{position.moves_remaining}</strong></span>
      {card.rank === 'K' && position.queen_restore_used && <span className="max-w-[45%] text-xs">Возврат ферзя доступен после перемешивания</span>}
      {position.can_redraw && <Button variant="outline" size="sm" className="h-11 shrink-0 gap-1 px-2 text-xs" disabled={disabled} onClick={onRedraw}><ArrowLeftRight size={14} /> Заменить</Button>}
      {position.can_end_series && <Button variant="outline" size="sm" className="h-11 shrink-0 px-3 text-xs" disabled={disabled} onClick={onEndSeries}>Завершить серию</Button>}
    </> : handMode ? <>
      {canChooseHand ? <Button className="min-h-11 flex-1" disabled={disabled} onClick={onShowHand}><Layers size={17} /> Выбрать карту · {handCount}</Button> : <p className="flex-1 px-2 py-2 text-center text-sm opacity-75">{position.room?.waiting ? 'Ожидаем игрока' : position.room && position.room.your_color !== turn ? 'Соперник выбирает карту' : 'Ожидаем раздачу'}</p>}
    </> : position.can_draw ? <Button className="min-h-11 flex-1" disabled={disabled} onClick={onDraw}><Layers size={17} /> Вытянуть карту</Button> : <p className="flex-1 px-2 py-2 text-center text-sm opacity-75">Ожидаем карту</p>}
  </div>;
}
