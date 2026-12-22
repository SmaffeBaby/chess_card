import { BarChart3, Grid2X2 } from 'lucide-react';
import { CARD_RANKS, PIECE_NAMES } from '@/constants/cards';
import type { BoardPressure, CardPerformance, PieceStats, PlayerComparison, SectorPressure } from '@/types/training';

const percentFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function percentShare(white: number, black: number) {
  return white + black > 0 ? Math.round(white / (white + black) * 1000) / 10 : null;
}

function ShareBar({ white, black }: SectorPressure) {
  const share = percentShare(white, black);
  return <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full border border-[#cbd3c7] bg-[#ecece3]">
    {share !== null && <><div className="h-full bg-[#dbe5d6]" style={{ width: `${share}%` }} /><div className="h-full bg-[#304a3b]" style={{ width: `${100 - share}%` }} /></>}
  </div>;
}

function SideHeading({ black = false, label }: { black?: boolean; label?: string }) {
  return <span className="flex items-center justify-center gap-1.5 text-xs font-semibold"><span className={`size-3 rounded-full border border-[#607467] ${black ? 'bg-[#304a3b]' : 'bg-white'}`} />{label ?? (black ? 'Чёрные' : 'Белые')}</span>;
}

function CardLeaders({ cards, metric, black = false }: { cards: CardPerformance[]; metric: 'plays' | 'points'; black?: boolean }) {
  const best = Math.max(0, ...cards.map(card => card[metric]));
  const leaders = CARD_RANKS.filter(rank => cards.some(card => card.rank === rank && card[metric] === best));
  if (!best) return <span className="text-sm opacity-50">—</span>;
  return <div className="flex min-w-0 flex-col items-center gap-1.5">
    <div className="flex flex-wrap justify-center gap-1">{leaders.map(rank => <span key={rank} className={`grid size-7 place-items-center rounded-md border text-sm font-bold ${black ? 'border-[#304a3b] bg-[#304a3b] text-white' : 'border-border bg-white text-foreground'}`}>{rank}</span>)}</div>
    <span className="text-xs font-medium tabular-nums">{metric === 'points' ? 'Очки' : 'Розыгрыши'} · {best}</span>
  </div>;
}

function MoveLeaders({ pieces, color }: { pieces: PieceStats[]; color: 'w' | 'b' }) {
  const side = pieces.filter(piece => piece.initial_piece.startsWith(color));
  const most = Math.max(0, ...side.map(piece => piece.moves ?? 0));
  if (!most) return <span className="text-sm opacity-50">—</span>;
  return <div className="flex min-w-0 flex-col items-center gap-1.5">
    <div className="flex flex-wrap justify-center gap-1">{side.filter(piece => piece.moves === most).map(piece => <span key={piece.start_square} className="rounded-md border border-border bg-white px-1.5 py-1 text-xs font-medium leading-tight">
      {PIECE_NAMES[piece.piece[1].toLowerCase()] ?? 'Король'} <span className="font-mono opacity-70">{piece.start_square}</span>
    </span>)}</div>
    <span className="text-xs font-medium tabular-nums">Ходы · {most}</span>
  </div>;
}

export function MatchComparison({ comparison, pieces, cardMode, shuffles }: { comparison: PlayerComparison; pieces: PieceStats[]; cardMode: boolean; shuffles?: SectorPressure }) {
  const { white, black } = comparison;
  const moves = (color: 'w' | 'b') => pieces.filter(piece => piece.initial_piece.startsWith(color)).reduce((count, piece) => count + (piece.moves ?? 0), 0);
  const metrics = [
    { label: 'Ходы', white: moves('w'), black: moves('b') },
    ...(cardMode && shuffles ? [{ label: 'Перемешивания', ...shuffles }] : []),
    { label: 'Шахи', white: white.checks, black: black.checks },
    { label: 'Взятые фигуры', white: white.captures, black: black.captures },
    ...(cardMode ? [{ label: 'Восстановленные фигуры', white: white.restored, black: black.restored }] : []),
  ];
  return <section className="rounded-xl border border-border bg-white/60 p-3 sm:p-4">
    <h3 className="mb-4 flex items-center gap-2 font-semibold"><BarChart3 size={18} className="text-primary" /> Сравнение сторон</h3>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] items-center gap-2 border-b border-border pb-2">
      <SideHeading /><span /><SideHeading black />
    </div>
    <div className="divide-y divide-border">
      {metrics.map(metric => <div key={metric.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] items-center gap-2 py-3 text-center">
        <span className={`text-lg font-semibold tabular-nums ${metric.white > metric.black ? 'text-primary' : ''}`}>{metric.white}</span>
        <div className="min-w-0 space-y-1.5"><p className="text-xs font-medium leading-tight sm:text-sm">{metric.label}</p><ShareBar white={metric.white} black={metric.black} /></div>
        <span className={`text-lg font-semibold tabular-nums ${metric.black > metric.white ? 'text-primary' : ''}`}>{metric.black}</span>
      </div>)}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] items-center gap-2 py-3 text-center">
        <MoveLeaders pieces={pieces} color="w" />
        <p className="text-xs font-medium leading-tight sm:text-sm">Больше всего ходов</p>
        <MoveLeaders pieces={pieces} color="b" />
      </div>
      {cardMode && <>
        {([{ label: 'Самая результативная карта', metric: 'points' }, { label: 'Самая используемая карта', metric: 'plays' }] as const).map(row => <div key={row.metric} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] items-center gap-2 py-3 text-center">
          <CardLeaders cards={white.cards} metric={row.metric} />
          <p className="text-xs font-medium leading-tight sm:text-sm">{row.label}</p>
          <CardLeaders cards={black.cards} metric={row.metric} black />
        </div>)}
      </>}
    </div>
    {cardMode && <p className="mt-2 text-xs leading-relaxed opacity-70">Карты одного номинала учитываются вместе, независимо от масти. Розыгрыш учитывается при первом действии по карте. Очки результативности равны стоимости взятых и восстановленных фигур (пешка — 1, конь и слон — 3, ладья — 5, ферзь — 9), плюс 1 за шах и 10 за мат.</p>}
  </section>;
}

const sectors = [
  { key: 'queenside', name: 'Ферзевый фланг', files: 'a–c' },
  { key: 'center', name: 'Центр', files: 'd–e' },
  { key: 'kingside', name: 'Королевский фланг', files: 'f–h' },
] as const;

function pressureWinner(white: number, black: number, labels: { white: string; black: string }) {
  if (!white && !black) return 'Нет данных';
  if (white === black) return 'Равно';
  return white > black ? labels.white : labels.black;
}

function SectorBoard({ pressure, labels }: { pressure: BoardPressure; labels: { white: string; black: string } }) {
  return <div aria-hidden="true" className="mx-auto w-full max-w-[220px] sm:mx-0">
    <div className="relative aspect-square overflow-hidden rounded-lg border border-[#78947c]">
      <div className="grid size-full grid-cols-8 grid-rows-8">
        {Array.from({ length: 64 }, (_, index) => <div key={index} className={(Math.floor(index / 8) + index % 8) % 2 ? 'bg-[#78947c]' : 'bg-[#e9e9d8]'} />)}
      </div>
      <div className="absolute inset-0 grid grid-cols-[3fr_2fr_3fr] divide-x-2 divide-[#f5f4ee]">
        {sectors.map(sector => {
          const { white, black } = pressure[sector.key];
          const share = percentShare(white, black);
          const blackLeads = black > white;
          const color = share === null || white === black ? 'bg-[#e9e9d8]/60 text-[#243c30]' : blackLeads ? 'bg-[#304a3b]/85 text-white' : 'bg-[#faf9f1]/80 text-[#243c30]';
          const winner = share === null ? '—' : `${percentFormat.format(Math.max(share, 100 - share))}%`;
          return <div key={sector.key} className={`flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center ${color}`}>
            <span className="text-[10px] font-semibold">{sector.files}</span>
            <span className="text-xs font-bold tabular-nums sm:text-sm">{winner}</span>
            <span className="text-[9px] font-medium leading-tight">{pressureWinner(white, black, labels)}</span>
          </div>;
        })}
      </div>
    </div>
  </div>;
}

export function PressureComparison({ pressure, labels = { white: 'Белые', black: 'Чёрные' } }: { pressure: BoardPressure; labels?: { white: string; black: string } }) {
  return <section className="rounded-xl border border-border bg-white/60 p-3 sm:p-4">
    <h3 className="flex items-center gap-2 font-semibold"><Grid2X2 size={18} className="text-primary" /> Давление по секторам</h3>
    <p className="mb-4 mt-1 text-xs opacity-70">Доля контроля клеток по всем сыгранным позициям.</p>
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
      <SectorBoard pressure={pressure} labels={labels} />
      <div className="min-w-0 space-y-3">
        <div className="flex items-center justify-between"><SideHeading label={labels.white} /><SideHeading black label={labels.black} /></div>
        {sectors.map(sector => {
          const control = pressure[sector.key];
          const whiteShare = percentShare(control.white, control.black);
          const blackShare = whiteShare === null ? null : 100 - whiteShare;
          return <div key={sector.key} className="space-y-1.5">
            <h4 className="text-center text-xs font-semibold sm:text-sm">{sector.name} <span className="font-normal opacity-60">{sector.files}</span></h4>
            <div className="flex items-center justify-between text-sm font-semibold tabular-nums" aria-label={`${sector.name}: ${labels.white} ${whiteShare === null ? 'нет данных' : `${percentFormat.format(whiteShare)}%`}, ${labels.black} ${blackShare === null ? 'нет данных' : `${percentFormat.format(blackShare)}%`}`}>
              <span>{whiteShare === null ? '—' : `${percentFormat.format(whiteShare)}%`}</span><span>{blackShare === null ? '—' : `${percentFormat.format(blackShare)}%`}</span>
            </div>
            <ShareBar {...control} />
          </div>;
        })}
      </div>
    </div>
    <p className="mt-4 text-xs leading-relaxed opacity-70">{pressure.samples ? `Учтено позиций: ${pressure.samples}. ` : 'Данные появятся после первого хода. '}После каждого хода или восстановления клетка учитывается один раз для каждой стороны, которая её атакует или защищает. Проценты показывают долю стороны в общем контроле сектора.</p>
  </section>;
}
