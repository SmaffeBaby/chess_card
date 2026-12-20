import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Search, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FavoriteOpeningButton } from '@/components/chess/FavoriteOpeningButton';
import { allOpeningsFromSquare, formatOpeningMoves, openingMoveFrom, openingTitle, prioritizeBlackOpenings, searchOpenings } from '@/utils/openings';
import type { OpeningIndex, OpeningLine, OpeningMatch } from '@/utils/openings';
import type { useOpeningFavorites } from '@/composables/useOpeningFavorites';

const PAGE_SIZE = 50;
const SQUARE_PAGE_SIZE = 10;

interface OpeningLibraryDialogProps {
  index: OpeningIndex;
  compatible: OpeningMatch[];
  squareMatches: OpeningMatch[];
  selectedSquare: string | null;
  preferBlack?: boolean;
  selectedName?: string;
  favorites: ReturnType<typeof useOpeningFavorites>;
  initialFavorites?: boolean;
  onSelect: (line: OpeningLine) => void;
  onClose: () => void;
}

export function OpeningLibraryDialog({ index, compatible, squareMatches, selectedSquare, preferBlack, selectedName, favorites, initialFavorites, onSelect, onClose }: OpeningLibraryDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'compatible' | 'all' | 'favorites'>(initialFavorites ? 'favorites' : compatible.length > 0 || !!selectedSquare ? 'compatible' : 'all');
  const [filterSquare, setFilterSquare] = useState(!initialFavorites);
  const [limit, setLimit] = useState(selectedSquare && !initialFavorites ? SQUARE_PAGE_SIZE : PAGE_SIZE);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    search.current?.focus();
    return () => element?.close();
  }, []);

  const square = filterSquare ? selectedSquare : null;
  const pageSize = square ? SQUARE_PAGE_SIZE : PAGE_SIZE;
  const available = square ? squareMatches : compatible;
  const availableByName = useMemo(() => new Map(available.map(match => [match.line.name, match])), [available]);
  const allSquareMatches = useMemo(() => square ? allOpeningsFromSquare(index, square, squareMatches) : [], [index, square, squareMatches]);
  const squareByName = useMemo(() => new Map(allSquareMatches.map(match => [match.line.name, match])), [allSquareMatches]);
  const choices = useMemo(() => {
    if (scope === 'compatible') return available.map(match => match.line);
    const lines = square ? allSquareMatches.map(match => match.line) : index.choices.map(line => availableByName.get(line.name)?.line ?? line);
    const scoped = scope === 'favorites' ? lines.filter(line => favorites.names.includes(line.name)) : lines;
    return preferBlack ? prioritizeBlackOpenings(scoped) : scoped;
  }, [scope, available, square, allSquareMatches, index, availableByName, preferBlack, favorites.names]);
  const filtered = useMemo(() => searchOpenings(choices, query), [choices, query]);
  const matchPly = (line: OpeningLine) => availableByName.get(line.name)?.ply ?? squareByName.get(line.name)?.ply ?? 0;
  const groups = square ? [
    { title: `Начинаются с ${square}`, lines: filtered.filter(line => line.uci[matchPly(line)].startsWith(square)) },
    { title: `Ход с ${square} позднее`, lines: filtered.filter(line => !line.uci[matchPly(line)].startsWith(square)) },
  ] : [{ title: null, lines: filtered }];
  const remaining = groups.reduce((count, group) => count + Math.max(0, group.lines.length - limit), 0);

  function selectScope(value: typeof scope) {
    setScope(value);
    if (value === 'favorites') setFilterSquare(false);
    setLimit(value === 'favorites' ? PAGE_SIZE : pageSize);
  }

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="opening-library-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-xl backdrop:bg-black/40">
    <div className="flex max-h-[85dvh] flex-col">
      <header className="shrink-0 border-b border-border p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-primary"><BookOpen size={19} /></span>
            <div><h2 id="opening-library-title" className="text-xl font-semibold">Библиотека дебютов</h2><p className="mt-1 text-xs opacity-65">{preferBlack ? 'Приоритет защит и ответов чёрных' : `${index.catalog.openings.length.toLocaleString('ru-RU')} вариантов по классификации ECO`}</p></div>
          </div>
          <Button size="sm" variant="outline" aria-label="Закрыть библиотеку" onClick={onClose}><X size={17} /></Button>
        </div>
        <label className="relative mt-5 block">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 opacity-55" />
          <input ref={search} type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} aria-label="Поиск дебютов" placeholder="Название, ECO или ходы" className="h-11 w-full rounded-xl border border-border bg-white/70 pl-10 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-primary" />
        </label>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Фильтр дебютов">
          <Button size="sm" variant={scope === 'compatible' ? 'default' : 'outline'} aria-pressed={scope === 'compatible'} onClick={() => selectScope('compatible')}>Из этой позиции · {available.length}</Button>
          <Button size="sm" variant={scope === 'all' ? 'default' : 'outline'} aria-pressed={scope === 'all'} onClick={() => selectScope('all')}>Все дебюты</Button>
          <Button size="sm" variant={scope === 'favorites' ? 'default' : 'outline'} aria-pressed={scope === 'favorites'} onClick={() => selectScope('favorites')}><Star size={15} /> Избранное · {favorites.names.length}</Button>
          {selectedSquare && <Button size="sm" variant={filterSquare ? 'default' : 'outline'} aria-pressed={filterSquare} onClick={() => { setFilterSquare(value => !value); setLimit(filterSquare ? PAGE_SIZE : SQUARE_PAGE_SIZE); }}>Ходы с {selectedSquare}</Button>}
        </div>
        {favorites.error && <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#a32626]"><p role="alert">{favorites.error}</p>{favorites.account && !favorites.ready && <Button variant="outline" size="sm" onClick={favorites.retry}>Повторить</Button>}</div>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-6">
        {filtered.length === 0 ? <p className="my-5 text-sm opacity-65">{scope === 'favorites' && !favorites.ready ? favorites.error ? 'Избранное недоступно.' : 'Загружаем избранное…' : query.trim() ? 'По вашему запросу ничего не найдено.' : square ? `Нет подходящих вариантов с ходом с ${square}.` : scope === 'favorites' ? 'Добавьте понравившиеся дебюты с помощью звёздочки.' : 'В этой позиции нет продолжений из библиотеки.'}</p> : groups.filter(group => group.lines.length > 0).map(group => <section key={group.title ?? 'all'}>
          {group.title && <h3 className="sticky top-0 z-10 rounded-lg bg-background px-2 py-2 text-sm font-semibold text-primary">{group.title} · {group.lines.length}</h3>}
          <ul className="divide-y divide-border">{group.lines.slice(0, limit).map(line => {
            const available = availableByName.get(line.name);
            const selected = selectedName === line.name;
            const startPly = matchPly(line);
            const squarePly = square ? openingMoveFrom(line, square, startPly) : -1;
            return <li key={line.name} className="flex items-start gap-1"><button type="button" onClick={() => onSelect(line)} className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl px-2 py-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'bg-muted' : ''}`}>
              <span className="mt-0.5 shrink-0 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs">{line.eco}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{openingTitle(line.name)}</span><span className="mt-1 block line-clamp-2 break-words font-mono text-xs leading-relaxed opacity-65">{formatOpeningMoves(line)}</span>{available && <span className="mt-1.5 block text-xs font-medium text-primary">{preferBlack ? 'Ответ' : 'Далее'} {line.san[available.ply]}</span>}{squarePly > startPly && <span className="mt-1 block font-mono text-xs font-medium text-primary">{square} → {line.uci[squarePly].slice(2, 4)} · {Math.floor(squarePly / 2) + 1}{squarePly % 2 ? '…' : '.'}{line.san[squarePly]}</span>}</span>
              {selected && <Check size={17} className="mt-1 shrink-0 text-primary" />}
            </button><div className="pt-2"><FavoriteOpeningButton name={line.name} favorites={favorites} /></div></li>;
          })}</ul>
        </section>)}
        {remaining > 0 && <Button variant="outline" className="my-4 w-full" onClick={() => setLimit(value => value + pageSize)}>Показать ещё · {remaining}</Button>}
      </div>
      <footer className="shrink-0 border-t border-border px-4 py-3 text-xs opacity-65 sm:px-6">
        <a href={index.catalog.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">База дебютов Lichess</a> · CC0
      </footer>
    </div>
  </dialog>;
}
