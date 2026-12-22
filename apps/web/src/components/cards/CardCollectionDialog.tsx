import { useEffect, useRef, useState } from 'react';
import { ArrowDownUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlayingCard } from '@/components/cards/PlayingCard';
import type { DiscardedCard, PlayerColor, PlayerDecks, PlayingCard as Card } from '@/types/training';
import { sortCardEntries } from '@/utils/cards';
import type { CardSort } from '@/utils/cards';
import { ALL_CARDS, PLAYER_SUITS, SUITS } from '@/constants/cards';

interface CardCollectionDialogProps {
  mode: 'deck' | 'discard';
  playerDecks: PlayerDecks | null;
  privateDeckOwner?: PlayerColor | null;
  initialPlayer?: PlayerColor;
  remainingCards: Card[];
  activeCard: Card | null;
  discardedCards: DiscardedCard[];
  onClose: () => void;
}

export function CardCollectionDialog({ mode, playerDecks, privateDeckOwner, initialPlayer, remainingCards, activeCard, discardedCards, onClose }: CardCollectionDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<PlayerColor | 'all'>(playerDecks ? initialPlayer ?? 'white' : 'all');
  const [sortBy, setSortBy] = useState<CardSort>(mode === 'discard' ? 'discard' : 'suit');
  const [descending, setDescending] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const discard = mode === 'discard';
  const player = playerDecks && filter !== 'all' ? filter : null;
  const inventory = player && playerDecks ? playerDecks[player].remaining_cards : remainingCards;
  const cards = player ? ALL_CARDS.filter(card => PLAYER_SUITS[player].includes(card.suit)) : ALL_CARDS;
  const owner = player === 'white' ? ' белых' : player === 'black' ? ' чёрных' : '';
  const available = new Set(inventory.map(card => `${card.rank}-${card.suit}`));
  const filtered: { card: Card; player: PlayerColor | null; available: boolean }[] = discard
    ? discardedCards.filter(entry => filter === 'all' || entry.player === filter).map(entry => ({ ...entry, available: true }))
    : cards.map(card => ({ card, player: null, available: available.has(`${card.rank}-${card.suit}`) }));
  const entries = sortCardEntries(filtered, sortBy, descending);

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="card-collection-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-border bg-background p-3 text-foreground sm:p-5 shadow-xl backdrop:bg-black/40 md:p-7">
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 id="card-collection-title" className="text-xl font-semibold">{discard ? 'Бита' + owner : player ? 'Колода' + owner : 'Карты в игре'}</h2>
        <p className="mt-1 text-sm opacity-65">{discard ? `Сброшено карт: ${filtered.length}` : `Осталось в колоде: ${inventory.length}`}</p>
      </div>
      <Button variant="outline" size="sm" aria-label="Закрыть окно карт" onClick={onClose} autoFocus><X size={18} /></Button>
    </div>
    {(discard || playerDecks) && <div role="group" aria-label="Фильтр по игроку" className="mt-5 flex flex-wrap gap-2">
      {([['all', 'Все'], ['white', 'Белые'], ['black', 'Чёрные']] as const).filter(([value]) => (!playerDecks || value !== 'all') && (discard || !privateDeckOwner || value === privateDeckOwner)).map(([value, label]) =>
        <Button key={value} size="sm" variant={filter === value ? 'default' : 'outline'} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</Button>
      )}
    </div>}
    <div className="mt-5 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="opacity-70">Сортировка</span>
        <select aria-label="Сортировка карт" value={sortBy} onChange={event => setSortBy(event.target.value as CardSort)} className="h-11 sm:h-8 rounded-lg border border-border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary">
          <option value="suit">По масти</option>
          <option value="rank">По достоинству</option>
          {discard && <option value="discard">По порядку сброса</option>}
        </select>
      </label>
      <Button variant="outline" size="sm" aria-label="Изменить направление сортировки" aria-pressed={descending} onClick={() => setDescending(value => !value)}>
        <ArrowDownUp size={15} />{sortBy === 'discard' ? (descending ? 'Сначала новые' : 'Сначала старые') : (descending ? 'По убыванию' : 'По возрастанию')}
      </Button>
    </div>
    {!discard && activeCard && (!player || PLAYER_SUITS[player].includes(activeCard.suit)) && <div className="mt-5 flex items-center gap-4 rounded-xl bg-muted p-3">
      <PlayingCard card={activeCard} small /><p className="text-sm">Сейчас разыгрывается</p>
    </div>}
    {!discard && <p className="mt-4 text-xs opacity-60">Бледные карты уже вышли из колоды.</p>}
    <div aria-live="polite" className="mt-5 pb-2">
      {entries.length ? <ul aria-label={discard ? 'Сброшенные карты' : 'Карты оставшейся колоды'} className={discard ? 'grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 md:grid-cols-7' : 'grid grid-cols-7 gap-x-1 gap-y-2 sm:gap-x-3 sm:gap-y-5'}>
        {entries.map((entry, index) => <li key={`${entry.card.rank}-${entry.card.suit}-${index}`} aria-disabled={!entry.available || undefined} aria-label={!entry.available ? `${entry.card.rank} ${SUITS[entry.card.suit].name} — нет в колоде` : undefined} title={!entry.available ? 'Нет в колоде' : undefined} className={`flex flex-col items-center gap-2 ${entry.available ? '' : 'opacity-25 grayscale'}`}>
          <PlayingCard card={entry.card} small responsive />
          {entry.player && <span className="text-xs opacity-70">{entry.player === 'white' ? 'Белые' : 'Чёрные'}</span>}
        </li>)}
      </ul> : <p className="py-8 text-center text-sm opacity-65">{discard ? (filter === 'all' ? 'В бите пока нет карт.' : 'У этого игрока пока нет карт в бите.') : 'Колода закончилась. При следующем вытягивании бита перемешается.'}</p>}
    </div>
  </dialog>;
}
