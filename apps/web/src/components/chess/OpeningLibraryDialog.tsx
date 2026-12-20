import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { allOpeningsFromSquare, formatOpeningMoves, openingMoveFrom, openingTitle, prioritizeBlackOpenings, searchOpenings } from '@/utils/openings';
import type { OpeningIndex, OpeningLine, OpeningMatch } from '@/utils/openings';

const PAGE_SIZE = 50;
const SQUARE_PAGE_SIZE = 10;

interface OpeningLibraryDialogProps {
  index: OpeningIndex;
  compatible: OpeningMatch[];
  squareMatches: OpeningMatch[];
  selectedSquare: string | null;
  preferBlack?: boolean;
  selectedName?: string;
  onSelect: (line: OpeningLine) => void;
  onClose: () => void;
}

export function OpeningLibraryDialog({ index, compatible, squareMatches, selectedSquare, preferBlack, selectedName, onSelect, onClose }: OpeningLibraryDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [onlyCompatible, setOnlyCompatible] = useState(compatible.length > 0 || !!selectedSquare);
  const [filterSquare, setFilterSquare] = useState(true);
  const [limit, setLimit] = useState(selectedSquare ? SQUARE_PAGE_SIZE : PAGE_SIZE);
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
    if (onlyCompatible) return available.map(match => match.line);
    const lines = square ? allSquareMatches.map(match => match.line) : index.choices.map(line => availableByName.get(line.name)?.line ?? line);
    return preferBlack ? prioritizeBlackOpenings(lines) : lines;
  }, [onlyCompatible, available, square, allSquareMatches, index, availableByName, preferBlack]);
  const filtered = useMemo(() => searchOpenings(choices, query), [choices, query]);
  const matchPly = (line: OpeningLine) => availableByName.get(line.name)?.ply ?? squareByName.get(line.name)?.ply ?? 0;
  const groups = square ? [
    { title: `Начинаются с ${square}`, lines: filtered.filter(line => line.uci[matchPly(line)].startsWith(square)) },
    { title: `Ход с ${square} позднее`, lines: filtered.filter(line => !line.uci[matchPly(line)].startsWith(square)) },
  ] : [{ title: null, lines: filtered }];
  const remaining = groups.reduce((count, group) => count + Math.max(0, group.lines.length - limit), 0);

  function selectFilter(value: boolean) {
    setOnlyCompatible(value);
    setLimit(pageSize);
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
          <Button size="sm" variant={onlyCompatible ? 'default' : 'outline'} aria-pressed={onlyCompatible} onClick={() => selectFilter(true)}>Из этой позиции · {available.length}</Button>
          <Button size="sm" variant={!onlyCompatible ? 'default' : 'outline'} aria-pressed={!onlyCompatible} onClick={() => selectFilter(false)}>Все дебюты</Button>
          {selectedSquare && <Button size="sm" variant={filterSquare ? 'default' : 'outline'} aria-pressed={filterSquare} onClick={() => { setFilterSquare(value => !value); setLimit(filterSquare ? PAGE_SIZE : SQUARE_PAGE_SIZE); }}>Ходы с {selectedSquare}</Button>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-6">
        {filtered.length === 0 ? <p className="my-5 text-sm opacity-65">{query.trim() ? 'По вашему запросу ничего не найдено.' : square ? `Нет подходящих вариантов с ходом с ${square}.` : 'В этой позиции нет продолжений из библиотеки.'}</p> : groups.filter(group => group.lines.length > 0).map(group => <section key={group.title ?? 'all'}>
          {group.title && <h3 className="sticky top-0 z-10 rounded-lg bg-background px-2 py-2 text-sm font-semibold text-primary">{group.title} · {group.lines.length}</h3>}
          <ul className="divide-y divide-border">{group.lines.slice(0, limit).map(line => {
            const available = availableByName.get(line.name);
            const selected = selectedName === line.name;
            const startPly = matchPly(line);
            const squarePly = square ? openingMoveFrom(line, square, startPly) : -1;
            return <li key={line.name}><button type="button" onClick={() => onSelect(line)} className={`flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'bg-muted' : ''}`}>
              <span className="mt-0.5 shrink-0 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs">{line.eco}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{openingTitle(line.name)}</span><span className="mt-1 block line-clamp-2 break-words font-mono text-xs leading-relaxed opacity-65">{formatOpeningMoves(line)}</span>{available && <span className="mt-1.5 block text-xs font-medium text-primary">{preferBlack ? 'Ответ' : 'Далее'} {line.san[available.ply]}</span>}{squarePly > startPly && <span className="mt-1 block font-mono text-xs font-medium text-primary">{square} → {line.uci[squarePly].slice(2, 4)} · {Math.floor(squarePly / 2) + 1}{squarePly % 2 ? '…' : '.'}{line.san[squarePly]}</span>}</span>
              {selected && <Check size={17} className="mt-1 shrink-0 text-primary" />}
            </button></li>;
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
