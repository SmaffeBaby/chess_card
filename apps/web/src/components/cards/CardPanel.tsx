import { useState } from 'react';
import { CardCollectionDialog } from '@/components/cards/CardCollectionDialog';
import { Button } from '@/components/ui/button';
import { PlayingCard } from '@/components/cards/PlayingCard';
import type { DeckView, PlayerColor, TrainingPosition } from '@/types/training';

type Collection = { mode: 'deck' | 'discard'; player?: PlayerColor };

interface CardPanelProps {
  position: TrainingPosition;
  disabled: boolean;
  onDraw: () => void;
  onRedraw: () => void;
  onEndSeries: () => void;
}

function PlayerDeck({ color, deck, active, redrawUsed, handCount, privateDeck, onOpen }: { color: PlayerColor; deck: DeckView; active: boolean; redrawUsed?: boolean; handCount?: number; privateDeck?: boolean; onOpen: (collection: Collection) => void }) {
  const name = color === 'white' ? 'Белые' : 'Чёрные';
  const owner = color === 'white' ? 'белых' : 'чёрных';
  return <section aria-label={`Карты ${owner}`} className={`min-w-0 rounded-xl border p-2.5 ${active ? 'border-[#6a8878] bg-muted' : 'border-border bg-white/40'}`}>
    <div className="mb-2 flex items-center gap-1.5"><span aria-hidden="true" className={`size-3 rounded-full border border-[#496657] ${color === 'white' ? 'bg-white' : 'bg-[#243c30]'}`} /><h3 className="text-sm font-semibold">{name}</h3></div>
    <div className="grid grid-cols-2 items-start gap-1 text-center">
      <button type="button" aria-label={privateDeck ? `Колода ${owner} скрыта` : `Посмотреть колоду ${owner}`} disabled={privateDeck} onClick={() => onOpen({ mode: 'deck', player: color })} className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-[11px] leading-tight">Колода · {deck.deck_remaining}</span>
        <span aria-hidden="true" className={`grid h-14 w-10 place-items-center rounded-lg border-[3px] border-white text-xl text-[#f5f4ee] shadow-sm outline outline-1 outline-border transition-transform group-hover:-translate-y-0.5 ${color === 'white' ? 'bg-[#9e484b]' : 'bg-[#243c30]'}`}>{color === 'white' ? '♥' : '♠'}</span>
      </button>
      <button type="button" aria-label={`Посмотреть биту ${owner}`} onClick={() => onOpen({ mode: 'discard', player: color })} className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-[11px] leading-tight">Бита · {deck.discard_count}</span>
        <span className="w-10 transition-transform group-hover:-translate-y-0.5">{deck.last_discard ? <PlayingCard card={deck.last_discard} small responsive /> : <span aria-hidden="true" className="grid h-14 w-10 place-items-center rounded-lg border border-dashed border-border opacity-50">—</span>}</span>
      </button>
    </div>
    {handCount !== undefined && <p className="mt-1 text-center text-xs font-medium text-primary">В руке · {handCount}</p>}
    {redrawUsed !== undefined && <p className={`mt-1 text-center text-xs ${redrawUsed ? 'opacity-55' : 'font-medium text-primary'}`}>Замена · {redrawUsed ? '0/1' : '1/1'}</p>}
    {deck.shuffle_count > 0 && <p className="mt-1 text-center text-[10px] opacity-65">Перемешиваний: {deck.shuffle_count}</p>}
  </section>;
}

export function CardPanel({ position: p, disabled, onDraw, onRedraw, onEndSeries }: CardPanelProps) {
  const [collection, setCollection] = useState<Collection | null>(null);
  const rank = p.active_card?.rank;
  const faceCard = rank && ['J', 'Q', 'K'].includes(rank);
  const newRules = !!p.player_decks;
  const whiteTurn = p.fen.split(' ')[1] === 'w';
  const handMode = p.mode === '7hands';
  const turn = whiteTurn ? 'white' : 'black';
  return <aside aria-label="Игральные карты" className="space-y-3 rounded-2xl border border-border bg-white/40 p-4 sm:space-y-5 sm:p-5">
    <div>
      <h2 className="text-lg font-semibold">Карта хода</h2>
      <p className="mt-1 text-sm opacity-70">{p.outcome ? p.outcome : p.in_check ? 'Шах — защитите короля' : p.can_draw ? 'Начните ход с колоды' : handMode && !p.active_card ? p.room && p.room.your_color !== turn ? 'Соперник выбирает карту' : 'Выберите карту из руки' : `Осталось ходов: ${p.moves_remaining}`}</p>
    </div>
    {p.active_card && <div className="flex justify-center"><PlayingCard card={p.active_card} responsive /></div>}
    {p.player_decks ? <div className="grid grid-cols-2 gap-2">
      {(['white', 'black'] as const).map(color => <PlayerDeck key={color} color={color} deck={p.player_decks![color]} active={!p.outcome && turn === color} redrawUsed={p.redraws_used?.[color]} handCount={p.player_hands?.[color].count} privateDeck={handMode && !!p.room && p.room.your_color !== color} onOpen={setCollection} />)}
    </div> : <>
      <div className="flex items-start justify-center gap-5 sm:gap-8">
        <button type="button" aria-label="Посмотреть карты в колоде" onClick={() => setCollection({ mode: 'deck' })} className="group flex flex-col items-center gap-2 rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-primary">
          <span className="text-xs">Колода · {p.deck_remaining}</span>
          <span aria-hidden="true" className="flex h-20 w-14 items-center justify-center rounded-xl border-4 border-white bg-[#243c30] text-3xl text-[#e9e9d8] shadow-sm outline outline-1 outline-border transition-transform group-hover:-translate-y-1">♠</span>
        </button>
        <button type="button" aria-label="Посмотреть биту" onClick={() => setCollection({ mode: 'discard' })} className="group flex flex-col items-center gap-2 rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-primary">
          <span className="text-xs">Бита · {p.discard_count}</span>
          <span className="transition-transform group-hover:-translate-y-1">
            {p.last_discard ? <PlayingCard card={p.last_discard} small /> : <span aria-hidden="true" className="flex h-20 w-14 items-center justify-center rounded-xl border border-dashed border-border text-sm opacity-50">—</span>}
          </span>
        </button>
      </div>
      {p.shuffle_count > 0 && <p className="text-center text-xs opacity-60">Перемешиваний: {p.shuffle_count}</p>}
    </>}
    {p.can_draw && <Button className="hidden h-11 w-full lg:flex" disabled={disabled} onClick={onDraw}>Вытянуть карту{newRules ? whiteTurn ? ' белых' : ' чёрных' : ''}</Button>}
    {p.active_card && p.redraws_used && <div>
      <Button variant="outline" className="hidden h-10 w-full lg:flex" disabled={disabled || !p.can_redraw} onClick={onRedraw}>Перевытянуть карту</Button>
      <p className="mt-1 text-xs opacity-70">{p.redraws_used[turn] ? 'Замена использована. Лимит обновится при следующем перемешивании этой колоды.' : 'Одна замена на текущий цикл колоды, до первого действия по карте.'}</p>
    </div>}
    {p.active_card && <div className="rounded-xl bg-muted p-3 text-sm">
      {faceCard ? 'Сделайте один ход или восстановите потерянную фигуру.' : newRules && rank === 'A' ? 'До двух ходов одной или двумя разными фигурами.' : newRules ? `Ходите разными фигурами. Осталось действий: ${p.moves_remaining}.` : `Сделайте ход фигурами. Осталось действий: ${p.moves_remaining}.`}
      {newRules && rank !== 'A' && p.moved_squares.length > 0 && <p className="mt-1 font-medium text-primary">Уже ходили {p.moved_squares.join(', ')}</p>}
      {rank === 'J' && newRules ? <p className="mt-1 opacity-70">Можно вернуть пешку, коня или слона.</p> : rank === 'J' || rank === 'Q' ? <p className="mt-1 opacity-70">Ферзя можно восстановить только картой K.</p> : null}
      {rank === 'K' && p.queen_restore_used && <p className="mt-1 font-medium text-primary">Вы уже восстановили ферзя. Следующее восстановление доступно после перемешивания вашей колоды.</p>}
      {faceCard && !p.restore_options.length && <p className="mt-1 opacity-70">Сейчас нет фигур, доступных для восстановления.</p>}
      {newRules && !faceCard && <p className="mt-1 opacity-70">Взятие или шах завершает серию.</p>}
    </div>}
    {p.can_end_series && <Button variant="outline" className="hidden h-10 w-full lg:flex" disabled={disabled} onClick={onEndSeries}>Завершить серию</Button>}
    <details className="border-t border-border pt-3 text-sm">
      <summary className="cursor-pointer font-medium">Правила карт</summary>
      <ul className="mt-3 list-disc space-y-2 pl-4 opacity-75">
        {newRules ? <>
          <li>A — до двух ходов одной или двумя разными фигурами.</li>
          <li>2, 3, 4 — до соответствующего числа ходов разными фигурами.</li>
          <li>J — один ход или восстановление пешки, коня либо слона.</li>
          <li>Q — один ход или восстановление любой фигуры, кроме ферзя и короля.</li>
          <li>K — один ход или восстановление любой фигуры, кроме короля.</li>
          <li>Взятие и шах завершают серию.</li>
          <li>У каждого игрока своя колода из 14 карт и своя бита. Когда колода опустеет, перемешивается только его бита.</li>
          {handMode ? <li>Играйте любую карту из руки. После использования всех семи получите новую руку. До розыгрыша первой карты можно один раз заменить до двух карт из первой семёрки. Следующая замена доступна после перемешивания колоды.</li> : <li>В течение каждого цикла своей колоды игрок может один раз сбросить вытянутую карту до первого действия и взять следующую. При перемешивании лимит обновляется до одной замены.</li>}
        </> : <>
          <li>2, 3, 4 — столько ходов любыми своими фигурами. A — один ход.</li>
          <li>J и Q — один ход или восстановление потерянной фигуры, кроме ферзя. K разрешает вернуть и ферзя.</li>
          <li>Шах сопернику завершает серию. Перед сгоранием оставшихся ходов появится подтверждение.</li>
          <li>Разыгранные карты уходят в общую биту. Когда колода опустеет, бита перемешается.</li>
        </>}
        <li>Картой K можно вернуть ферзя один раз до следующего перемешивания своей колоды.</li>
        <li>Восстановление завершает карту. При шахе оно разрешено, только если защищает короля.</li>
      </ul>
    </details>
    {collection && <CardCollectionDialog key={`${collection.mode}-${collection.player ?? 'all'}`} mode={collection.mode} initialPlayer={collection.player} playerDecks={p.player_decks} privateDeckOwner={handMode && p.room ? p.room.your_color : undefined} remainingCards={p.remaining_cards} activeCard={p.active_card} discardedCards={p.discarded_cards} onClose={() => setCollection(null)} />}
  </aside>;
}
