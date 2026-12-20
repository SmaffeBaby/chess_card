import { useState } from 'react';
import { ArrowRight, BookOpen, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Eye, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OpeningLibraryDialog } from '@/components/chess/OpeningLibraryDialog';
import { FavoriteOpeningButton } from '@/components/chess/FavoriteOpeningButton';
import { blackOpeningSuggestions, openingFamily, openingMoveFrom, openingSuggestions, openingTitle } from '@/utils/openings';
import type { OpeningLine, OpeningMatch } from '@/utils/openings';
import type { useOpeningBook } from '@/composables/useOpeningBook';
import { useOpeningFavorites } from '@/composables/useOpeningFavorites';

interface OpeningPanelProps {
  book: ReturnType<typeof useOpeningBook>;
  canAct: boolean;
  whiteTurn: boolean;
  onMove: (uci: string) => void;
  onClearSquare: () => void;
}

function SuggestionList({ title, matches, square, preferBlack, onSelect, favorites }: { title: string; matches: OpeningMatch[]; square?: string; preferBlack?: boolean; onSelect: (line: OpeningLine) => void; favorites: ReturnType<typeof useOpeningFavorites> }) {
  if (!matches.length) return null;
  return <div>
    <h3 className="mb-1.5 text-sm font-medium">{title}</h3>
    <ul className="divide-y divide-border">
      {matches.map(({ line, ply }) => {
        const squarePly = square ? openingMoveFrom(line, square, ply) : -1;
        return <li key={line.name} className="flex items-center gap-1"><button type="button" onClick={() => onSelect(line)} className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{openingTitle(line.name)}</span><span className="mt-0.5 block font-mono text-xs opacity-55">{line.eco} · {preferBlack ? 'Ответ' : 'Далее'} {line.san[ply]}</span>{squarePly > ply && <span className="mt-1 block font-mono text-xs font-medium text-primary">{square} → {line.uci[squarePly].slice(2, 4)} · {Math.floor(squarePly / 2) + 1}{squarePly % 2 ? '…' : '.'}{line.san[squarePly]}</span>}</span>
          <ArrowRight size={15} className="shrink-0 text-primary opacity-55 group-hover:opacity-100" />
        </button><FavoriteOpeningButton name={line.name} favorites={favorites} /></li>;
      })}
    </ul>
  </div>;
}

export function OpeningPanel({ book, canAct, whiteTurn, onMove, onClearSquare }: OpeningPanelProps) {
  const [libraryOpen, setLibraryOpen] = useState<'library' | 'favorites' | null>(null);
  const favorites = useOpeningFavorites();
  const { current, selected, next, suggestions, index, preview, selectedSquare, squareMatches, preferBlack } = book;
  const line = preview?.line ?? selected?.line;
  const direct = selectedSquare ? squareMatches.filter(match => match.line.uci[match.ply].startsWith(selectedSquare)) : [];
  const later = selectedSquare ? squareMatches.filter(match => !match.line.uci[match.ply].startsWith(selectedSquare)) : [];
  const laterFamilies = new Map<string, OpeningMatch>();
  for (const match of later) {
    const family = openingFamily(match.line.name);
    if (!laterFamilies.has(family)) laterFamilies.set(family, match);
  }
  const laterPreview = [...laterFamilies.values(), ...later.filter(match => laterFamilies.get(openingFamily(match.line.name)) !== match)].slice(0, 3);
  return <section aria-label="Дебюты" className="mb-4 space-y-4 rounded-2xl border border-border bg-white/40 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen size={19} className="text-primary" /> Дебюты</h2>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={!index} aria-label={`Избранные дебюты (${favorites.names.length})`} title="Избранное" onClick={() => setLibraryOpen('favorites')}><Star size={15} fill={favorites.names.length ? 'currentColor' : 'none'} />{favorites.names.length > 0 && <span>{favorites.names.length}</span>}</Button>
        <Button variant="outline" size="sm" disabled={!index} onClick={() => setLibraryOpen('library')}>Библиотека</Button>
      </div>
    </div>
    {favorites.error && <div className="flex items-center gap-2 text-xs text-[#a32626]"><p role="alert" className="min-w-0 flex-1">{favorites.error}</p>{favorites.account && !favorites.ready && <Button variant="outline" size="sm" onClick={favorites.retry}>Повторить</Button>}</div>}
    {book.error ? <div className="space-y-2"><p role="alert" className="text-sm opacity-65">Не удалось загрузить дебюты.</p><Button variant="outline" size="sm" onClick={book.retry}>Повторить</Button></div> : !index ? <p role="status" className="text-sm opacity-65">Загружаем библиотеку…</p> : <>
      {!preview && current && <div className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2.5"><div><p className="text-xs opacity-65">Текущий дебют · {current.eco}</p><p className="mt-1 text-sm font-semibold leading-snug">{openingTitle(current.name)}</p></div><FavoriteOpeningButton name={current.name} favorites={favorites} /></div>}
      {selected && line && <div className="space-y-3 rounded-xl border border-[#8da694] bg-[#edf1e8] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-xs font-medium text-primary">Выбранный вариант · {line.eco}</p><h3 className="mt-1 text-sm font-semibold leading-snug">{openingTitle(line.name)}</h3></div>
          <div className="flex shrink-0 items-center"><FavoriteOpeningButton name={line.name} favorites={favorites} /><button type="button" aria-label="Отменить выбор дебюта" className="shrink-0 rounded-md p-1 opacity-65 hover:bg-white focus-visible:outline-2 focus-visible:outline-primary" onClick={book.clear}><X size={16} /></button></div>
        </div>
        <div className="flex flex-wrap gap-x-1.5 gap-y-1 font-mono text-xs leading-relaxed" aria-label="Последовательность ходов">
          {line.san.map((san, ply) => {
            const active = preview ? ply === preview.ply - 1 : ply === selected.ply;
            const passed = preview ? ply < preview.ply : selected.ply !== null && ply < selected.ply;
            return <span key={ply} className="inline-flex items-center gap-1">
              {ply % 2 === 0 && <span className="opacity-55">{Math.floor(ply / 2) + 1}.</span>}
              <button type="button" aria-label={`Предпросмотр хода ${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`} aria-pressed={!!preview && active} onClick={() => book.previewAt(ply + 1)} className={`rounded px-1.5 py-1 hover:ring-1 hover:ring-primary focus-visible:outline-2 focus-visible:outline-primary ${active ? 'bg-[#235d46] font-semibold text-white' : passed ? 'text-primary' : 'opacity-75'}`}>{san}</button>
            </span>;
          })}
        </div>
        {preview ? <div className="space-y-2 rounded-lg bg-white/65 p-3">
          <p role="status" className="text-xs font-medium text-primary">Предпросмотр · {preview.ply} / {line.uci.length}</p>
          <div className="flex flex-wrap items-center justify-between gap-1" role="group" aria-label="Ходы предпросмотра">
            <Button size="sm" variant="outline" className="px-2" aria-label="Начальная позиция дебюта" disabled={preview.ply === 0} onClick={() => book.previewAt(0)}><ChevronFirst size={17} /></Button>
            <Button size="sm" variant="outline" className="px-2" aria-label="Предыдущий ход дебюта" disabled={preview.ply === 0} onClick={() => book.previewAt(preview.ply - 1)}><ChevronLeft size={17} /></Button>
            <Button size="sm" variant="outline" className="px-2" aria-label="Следующий ход дебюта" disabled={preview.ply === line.uci.length} onClick={() => book.previewAt(preview.ply + 1)}><ChevronRight size={17} /></Button>
            <Button size="sm" variant="outline" className="px-2" aria-label="Последняя позиция дебюта" disabled={preview.ply === line.uci.length} onClick={() => book.previewAt(line.uci.length)}><ChevronLast size={17} /></Button>
          </div>
          <Button size="sm" className="w-full" onClick={book.exitPreview}>Вернуться к партии</Button>
        </div> : <>
          <Button size="sm" variant="outline" className="w-full" onClick={() => book.previewAt(selected.ply ?? 0)}><Eye size={16} /> Предпросмотр</Button>
          {next ? <div className="rounded-lg bg-white/65 p-3">
            <p className="text-xs opacity-65">Следующий ход {whiteTurn ? 'белых' : 'чёрных'}</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2"><span className="font-mono text-xl font-semibold text-primary">{next.san}</span><span className="font-mono text-xs opacity-65">{next.uci.slice(0, 2)} → {next.uci.slice(2, 4)}</span></div>
            {canAct && <Button size="sm" className="mt-2 w-full" onClick={() => onMove(next.uci)}>Сделать ход</Button>}
          </div> : selected.ply === selected.line.uci.length ? <p className="text-sm font-medium text-primary">Вариант разыгран.</p> : selected.ply === null ? <p className="text-sm leading-relaxed opacity-75">Выбранный вариант не соответствует текущей позиции. Можно выбрать другое продолжение или вернуться к началу.</p> : <p className="text-sm opacity-65">Следующий ход сейчас недоступен.</p>}
        </>}
      </div>}
      {!preview && (selectedSquare ? <>
        <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-primary">
          <span>Ходы с клетки <span className="font-mono">{selectedSquare}</span></span>
          <button type="button" aria-label="Снять фильтр по фигуре" onClick={onClearSquare} className="rounded p-1 hover:bg-background focus-visible:outline-2 focus-visible:outline-primary"><X size={15} /></button>
        </div>
        <SuggestionList title={`Начинаются с ${selectedSquare}`} matches={preferBlack ? blackOpeningSuggestions(direct, 3) : openingSuggestions(direct, current, 3)} square={selectedSquare} preferBlack={preferBlack} onSelect={book.select} favorites={favorites} />
        <SuggestionList title={`Ход с ${selectedSquare} позднее`} matches={laterPreview} square={selectedSquare} preferBlack={preferBlack} onSelect={book.select} favorites={favorites} />
        {squareMatches.length === 0 && <p className="text-sm opacity-65">Нет подходящих вариантов для этой фигуры из текущей позиции.</p>}
        {squareMatches.length > 0 && <Button variant="outline" size="sm" className="w-full" onClick={() => setLibraryOpen('library')}>Все подходящие · {squareMatches.length}</Button>}
      </> : suggestions.length > 0 ? <SuggestionList title={preferBlack ? 'Защиты и ответы чёрных' : 'Доступные продолжения'} matches={suggestions} preferBlack={preferBlack} onSelect={book.select} favorites={favorites} /> : !selected && <p className="text-sm opacity-65">В этой позиции нет продолжений из дебютной библиотеки.</p>)}
    </>}
    {libraryOpen && index && <OpeningLibraryDialog index={index} compatible={book.compatible} squareMatches={book.squareMatches} selectedSquare={selectedSquare} preferBlack={preferBlack} selectedName={selected?.line.name} favorites={favorites} initialFavorites={libraryOpen === 'favorites'} onClose={() => setLibraryOpen(null)} onSelect={line => { book.select(line); setLibraryOpen(null); }} />}
  </section>;
}
