import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, Clock3, Crown, Footprints, Shuffle, Trophy, X } from 'lucide-react';
import { defaultPieces } from 'react-chessboard';
import { MatchComparison, PressureComparison } from '@/components/chess/MatchComparison';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/utils/duration';
import { PIECE_NAMES } from '@/constants/cards';
import type { ClassicStats, HistoryEntry, PieceStats, PlayerDecks } from '@/types/training';

const pieceName = (code: string) => PIECE_NAMES[code[1].toLowerCase()] ?? 'Король';
const sideName = (piece: PieceStats) => piece.initial_piece[0] === 'w' ? 'Белые' : 'Чёрные';

function PieceIcon({ code }: { code: string }) {
  const Piece = defaultPieces[code];
  return <span aria-hidden="true" className="inline-flex size-8 shrink-0 rounded-md bg-[#e4e6d9] p-0.5">
    {Piece && <Piece svgStyle={{ width: '100%', height: '100%' }} />}
  </span>;
}

interface GraphNavigation {
  history?: HistoryEntry[];
  onOpenStep?: (index: number) => void;
  stepDisabled?: boolean;
}

export function MaterialGraph({ points, cardMode = false, history, onOpenStep, stepDisabled }: { points: ClassicStats['material']; cardMode?: boolean } & GraphNavigation) {
  const [selected, setSelected] = useState<number | null>(null);
  const last = points.length - 1;
  if (last < 0) return null;
  const active = Math.min(selected ?? last, last);
  const point = points[active];
  const action = history?.find(entry => entry.index === point.index);
  const limit = Math.max(2, ...points.map(point => Math.abs(point.balance)));
  const width = 560, height = 172, left = 32, right = 544, mid = 86, amplitude = 65;
  const x = (index: number) => left + (right - left) * index / Math.max(1, last);
  const y = (balance: number) => mid - balance / limit * amplitude;
  const line = points.map((point, index) => `${x(index)},${y(point.balance)}`).join(' ');
  const area = `${left},${mid} ${line} ${x(last)},${mid}`;
  const balanceText = point.balance === 0 ? 'Равенство' : `${point.balance > 0 ? 'Белые' : 'Чёрные'} +${Math.abs(point.balance)}`;
  const stepLabel = active === 0 ? 'Начало' : cardMode ? `Действие ${active}` : `${Math.ceil(point.index / 2)}${point.index % 2 ? '.' : '…'} ход`;
  const endLabel = cardMode ? `Действий: ${last}` : last ? `${Math.ceil(points[last].index / 2)} ход` : '0 ходов';
  return <div>
    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="font-medium text-primary">Баланс материала</span>
      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums">{stepLabel} · {balanceText}</span>
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} className={`w-full ${last > 0 ? 'cursor-crosshair' : ''}`} role="img" aria-label={`Баланс материала от начала до конца. ${stepLabel}. ${balanceText}.`}
      onClick={event => {
        if (last === 0) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const graphX = (event.clientX - rect.left) / rect.width * width;
        const index = Math.round((graphX - left) / (right - left) * last);
        setSelected(Math.max(0, Math.min(last, index)));
      }}>
      <rect x={left} y="12" width={right - left} height={mid - 12} rx="5" fill="#dce8df" opacity=".55" />
      <rect x={left} y={mid} width={right - left} height={height - mid - 12} rx="5" fill="#e2dce6" opacity=".55" />
      {[-limit, 0, limit].map(balance => <g key={balance}>
        <line x1={left} x2={right} y1={y(balance)} y2={y(balance)} stroke="#a4ada3" strokeDasharray={balance ? '4 5' : undefined} />
        <text x={left - 7} y={y(balance) + 4} fontSize="12" fill="#526158" textAnchor="end">{balance > 0 ? '+' : ''}{balance}</text>
      </g>)}
      <polygon points={area} fill="#72927a" opacity=".2" />
      <polyline points={line} fill="none" stroke="#235d46" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={x(active)} x2={x(active)} y1="12" y2={height - 12} stroke="#9b763d" strokeDasharray="4 4" />
      <circle cx={x(active)} cy={y(point.balance)} r="5" fill="#b98631" stroke="#fff" strokeWidth="2" />
    </svg>
    <div className="flex items-center justify-between text-xs opacity-70"><span>Начало</span><span>{endLabel}</span></div>
    <input type="range" aria-label={cardMode ? 'Действие на графике' : 'Ход на графике'} aria-valuetext={`${stepLabel}, ${balanceText}`} min={0} max={Math.max(1, last)} value={active}
      disabled={last === 0} onChange={event => setSelected(Number(event.target.value))} className="mt-2 block w-full cursor-pointer accent-primary disabled:cursor-default" />
    {onOpenStep && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background p-2.5">
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-[11px] font-medium opacity-65">Выбранная позиция · {stepLabel}</p>
        <p className="mt-0.5 text-sm font-medium leading-snug">{action ? `${action.player === 'white' ? 'Белые' : 'Чёрные'} · ${action.label}` : point.index === 0 ? 'Начальная позиция' : stepLabel}</p>
      </div>
      <Button variant="outline" size="sm" className="h-11 shrink-0 gap-1.5 sm:h-8" disabled={stepDisabled} onClick={() => onOpenStep(point.index)}>{point.index === 0 ? 'К началу' : 'Открыть ход'} <ArrowUpRight size={15} /></Button>
    </div>}
    <p className="mt-2 text-xs opacity-65">Выше нуля лидируют белые, ниже — чёрные. Пешка — 1, конь и слон — 3, ладья — 5, ферзь — 9.</p>
  </div>;
}

function PieceTable({ pieces, color }: { pieces: PieceStats[]; color: 'w' | 'b' }) {
  const side = pieces.filter(piece => piece.initial_piece.startsWith(color));
  return <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-white/70">
    <div className="flex items-center justify-between bg-muted px-3 py-2.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><span className={`size-3 rounded-full border border-[#65776a] ${color === 'w' ? 'bg-white' : 'bg-[#182b23]'}`} />{color === 'w' ? 'Белые' : 'Чёрные'}</h3>
      <span className="text-xs opacity-70">Взято {side.reduce((sum, p) => sum + p.kills, 0)}</span>
    </div>
    <table className="w-full text-sm">
      <thead><tr className="border-b border-border text-left text-xs opacity-65"><th className="px-3 py-2 font-medium">Фигура</th><th className="px-1 text-center font-medium">Ходы</th><th className="px-1 text-center font-medium" title="Взято / потеряна">K/D</th><th className="px-3 text-right font-medium">Клетки</th></tr></thead>
      <tbody>{side.map(piece => <tr key={piece.start_square} className="border-b border-border/70 last:border-0">
        <td className="px-3 py-1.5"><div className="flex items-center gap-2">
          <span className={piece.square === null ? 'opacity-55' : ''}><PieceIcon code={piece.piece} /></span>
          <div className="min-w-0"><div className="text-xs font-medium sm:text-sm">{pieceName(piece.piece)} <span className="font-mono text-xs opacity-65">{piece.start_square}</span>{piece.checkmate && <span title="Поставила мат" className="ml-1 text-[#a8721b]">★</span>}</div>
            <div className="text-[10px] opacity-60">{piece.square === null ? 'Потеряна' : `На ${piece.square}`}{piece.square !== null && piece.deaths > 0 && ' · Восстановлена'}{piece.piece !== piece.initial_piece && ' · Превращение'}</div></div>
        </div></td>
        <td className="px-1 text-center font-mono text-xs tabular-nums sm:text-sm">{piece.moves ?? 0}</td>
        <td className="whitespace-nowrap px-1 text-center font-mono text-xs tabular-nums sm:text-sm"><span className="font-semibold text-primary">{piece.kills}</span><span className="opacity-45"> / </span><span className={piece.deaths ? 'text-[#a32626]' : 'opacity-55'}>{piece.deaths}</span></td>
        <td className="px-3 text-right font-mono text-xs tabular-nums opacity-75">{piece.initial_piece.endsWith('P') ? piece.pawn_distance : '—'}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}

export function MatchStatistics({ stats, outcome, onClose, cardMode = false, history, onOpenStep, stepDisabled, startedAt, finishedAt, timingEstimated, shuffleCount = 0, playerDecks }: { startedAt?: number | null; finishedAt?: number | null; timingEstimated?: boolean; shuffleCount?: number; playerDecks?: PlayerDecks | null; stats: ClassicStats; outcome: string | null; onClose: () => void; cardMode?: boolean } & GraphNavigation) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!startedAt || finishedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, finishedAt]);
  const totalMoves = stats.pieces.reduce((sum, piece) => sum + (piece.moves ?? 0), 0);
  const duration = startedAt ? formatDuration(((finishedAt ?? now) - startedAt) / 1000) : '—';
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const score = (piece: PieceStats) => piece.captured_value + (piece.checkmate ? 10 : 0);
  const bestScore = Math.max(0, ...stats.pieces.map(score));
  const bestKills = Math.max(0, ...stats.pieces.filter(piece => score(piece) === bestScore).map(piece => piece.kills));
  const mvp = bestScore ? stats.pieces.filter(piece => score(piece) === bestScore && piece.kills === bestKills) : [];
  const pawnLeaders = (['w', 'b'] as const).map(color => {
    const pawns = stats.pieces.filter(piece => piece.initial_piece === `${color}P`);
    const distance = Math.max(0, ...pawns.map(piece => piece.pawn_distance));
    return { color, distance, pawns: pawns.filter(piece => piece.pawn_distance === distance) };
  });
  const longest = Math.max(...pawnLeaders.map(leader => leader.distance));
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="match-stats-title"
    className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto rounded-2xl border border-border bg-background text-foreground shadow-2xl backdrop:bg-[#11261e]/60 sm:w-[calc(100%-2rem)]">
    <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-[#f5f4ee] px-4 py-4 sm:px-6">
      <div><p className="flex items-center gap-2 text-xs font-semibold text-primary">{outcome ? <><Trophy size={15} /> Итоги партии</> : <><Activity size={15} /> Партия продолжается</>}</p><h2 id="match-stats-title" className="mt-1 text-xl font-bold sm:text-2xl">Статистика матча</h2>{outcome && <p className="mt-1 text-sm opacity-75">{outcome}</p>}</div>
      <Button variant="outline" size="sm" aria-label="Закрыть статистику" onClick={onClose} autoFocus><X size={18} /></Button>
    </header>
    <div className="space-y-5 p-4 sm:p-6">
      <div className={`grid grid-cols-2 gap-2 ${cardMode ? 'sm:grid-cols-3' : ''}`}>
        <section className="rounded-xl border border-border bg-white/60 p-3"><p className="flex items-center gap-1.5 text-xs opacity-70"><Clock3 size={15} /> Время партии</p><p className="mt-1 text-lg font-semibold tabular-nums">{timingEstimated && startedAt ? '≈ ' : ''}{duration}</p></section>
        <section className="rounded-xl border border-border bg-white/60 p-3"><p className="flex items-center gap-1.5 text-xs opacity-70"><Activity size={15} /> Всего ходов</p><p className="mt-1 text-lg font-semibold tabular-nums">{totalMoves}</p></section>
        {cardMode && <section className="col-span-2 rounded-xl border border-border bg-white/60 p-3 sm:col-span-1"><p className="flex items-center gap-1.5 text-xs opacity-70"><Shuffle size={15} /> Перемешиваний колод</p><p className="mt-1 text-lg font-semibold tabular-nums">{shuffleCount}</p></section>}
      </div>
      {stats.comparison && <MatchComparison comparison={stats.comparison} pieces={stats.pieces} cardMode={cardMode} shuffles={playerDecks ? { white: playerDecks.white.shuffle_count, black: playerDecks.black.shuffle_count } : undefined} />}
      {stats.pressure && <PressureComparison pressure={stats.pressure} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-[#d9c99f] bg-[#f4ead1] p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#805a22]"><Crown size={18} /> MVP партии</h3>
          {mvp.length ? <div className="mt-3 space-y-2">{mvp.map(piece => <div key={piece.start_square} className="flex items-center gap-2"><PieceIcon code={piece.piece} /><div className="min-w-0 flex-1"><p className="font-semibold">{pieceName(piece.piece)} · {piece.start_square}</p><p className="text-xs opacity-70">{sideName(piece)} · K/D {piece.kills}/{piece.deaths}{piece.checkmate ? ' · Мат' : ''}</p></div><span className="text-xl font-bold tabular-nums text-[#805a22]">{score(piece)}</span></div>)}</div> : <p className="mt-3 text-sm opacity-70">Без взятий или мата</p>}
          <p className="mt-3 text-xs opacity-70">Очки за стоимость взятых фигур и +10 за мат. При равенстве учитываются взятия.</p>
        </section>
        <section className="rounded-xl border border-[#c6d9c8] bg-[#e7eee2] p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-primary"><Footprints size={18} /> Забег пешек</h3>
          <div className="mt-3 space-y-3">{pawnLeaders.map(leader => <div key={leader.color}>
            <div className="flex items-center justify-between gap-2 text-sm"><span className="flex min-w-0 items-center gap-1 font-medium"><PieceIcon code={`${leader.color}P`} />{leader.color === 'w' ? 'Белые' : 'Чёрные'} {leader.distance > 0 && leader.distance === longest && <Trophy size={15} className="shrink-0 text-[#9b763d]" />}</span><span className="shrink-0 font-semibold tabular-nums">{leader.distance} кл.</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/80"><div className={`h-full rounded-full ${leader.color === 'w' ? 'bg-[#739379]' : 'bg-[#243c30]'}`} style={{ width: `${leader.distance / Math.max(6, longest) * 100}%` }} /></div>
            <p className="mt-1 text-xs opacity-65">{leader.distance > 0 ? leader.pawns.map(pawn => pawn.start_square).join(', ') : 'Без продвижения'}</p>
          </div>)}</div>
          {longest > 0 && <p className="mt-3 text-xs font-medium text-primary">{pawnLeaders.every(leader => leader.distance === longest) ? 'Обе стороны прошли одинаковое расстояние' : `Лидируют ${pawnLeaders[0].distance === longest ? 'белые' : 'чёрные'}`}</p>}
        </section>
      </div>
      <section className="rounded-xl border border-border bg-white/60 p-4">
        <h3 className="mb-3 flex items-center gap-2 font-semibold"><Activity size={18} className="text-primary" /> Ход партии</h3>
        <MaterialGraph points={stats.material} cardMode={cardMode} history={history} onOpenStep={onOpenStep} stepDisabled={stepDisabled} />
      </section>
      <section><h3 className="font-semibold">Статистика всех фигур</h3><p className="mb-3 mt-1 text-xs opacity-70">Ходы учитываются для каждой фигуры. Рокировка считается ходом короля, восстановления учитываются отдельно. K/D — взято фигур / потери. Клетки — {cardMode ? 'суммарный путь пешки по вертикали за все жизни. Восстановление сохраняет K/D и начинает новую серию взятий.' : 'путь пешки по вертикали до превращения.'}</p>
        <div className="grid gap-3 sm:grid-cols-2"><PieceTable pieces={stats.pieces} color="w" /><PieceTable pieces={stats.pieces} color="b" /></div>
      </section>
      <Button className="w-full" variant="outline" onClick={onClose}>Вернуться к доске</Button>
    </div>
  </dialog>;
}
