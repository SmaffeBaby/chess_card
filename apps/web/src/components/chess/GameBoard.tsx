import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Activity, ArrowLeft, BarChart3 } from 'lucide-react';
import { NavLink } from '@/components/ui/NavLink';
import { RoomBanner } from '@/components/rooms/RoomBanner';
import type { RoomInfo } from '@/types/rooms';
import { CardPanel } from '@/components/cards/CardPanel';
import { MoveHistory } from '@/components/chess/MoveHistory';
import { OpeningPanel } from '@/components/chess/OpeningPanel';
import { TacticalPanel } from '@/components/chess/TacticalPanel';
import { BoardControls } from '@/components/chess/BoardControls';
import { CapturedPieces } from '@/components/chess/CapturedPieces';
import { RestorePieces } from '@/components/chess/RestorePieces';
import { GAME_MODES } from '@/constants/modes';
import type { GameMode } from '@/types/training';
import { PromotionDialog } from '@/components/chess/PromotionDialog';
import { ResignDialog } from '@/components/chess/ResignDialog';
import { CheckMoveDialog } from '@/components/chess/CheckMoveDialog';
import { MatchStatistics, MaterialGraph } from '@/components/chess/MatchStatistics';
import { TrainingChessboard } from '@/components/chess/TrainingChessboard';
import { useTrainingBoard } from '@/composables/useTrainingBoard';
import { useOpeningBook } from '@/composables/useOpeningBook';

export function GameBoard({ roomId, initialRoom, mode = '28card' }: { roomId?: string; initialRoom?: RoomInfo; mode?: GameMode }) {
  const board = useTrainingBoard(roomId, mode);
  const openingBook = useOpeningBook(board.position, board.selectedSquare, !roomId);
  const [tacticalHint, setTacticalHint] = useState<{ fen: string; uci: string } | null>(null);
  const [resignOpen, setResignOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const preview = openingBook.preview;
  const cardMode = board.position.mode === '28card';
  const stats = board.position.classic_stats;
  const room = board.position.room ?? initialRoom;
  const requester = board.position.room?.takeback_requested_by;
  const requestedByMe = requester === room?.your_color;
  const locked = !!preview || board.pending || board.reviewing || (!!roomId && !board.position.room?.can_act);
  const restoreRole = board.connected && !locked ? board.selectedRestoreRole : null;
  const restoreSquares = board.position.restore_options.filter(option => option.role === restoreRole).map(option => option.square);
  const whiteTurn = board.fen.split(' ')[1] === 'w';
  const turnText = whiteTurn ? 'Ход белых' : 'Ход чёрных';
  const gameFinished = !board.reviewing && (room?.finished || board.position.outcome);
  const canResign = board.connected && !board.pending && !preview && !board.reviewing
    && !board.position.outcome && !room?.finished && (!roomId || (!!room?.your_color && !room.waiting));
  const resignColor = room?.your_color ?? (whiteTurn ? 'white' : 'black');
  useEffect(() => { if (!canResign) setResignOpen(false); }, [canResign]);
  const tactics = board.position.tactical_moves;
  const showTactics = openingBook.preferBlack && board.connected && !preview && !gameFinished;
  const activeTactic = showTactics && tacticalHint?.fen === board.fen
    ? tactics.find(move => move.uci === tacticalHint.uci)?.uci ?? null : null;
  const tacticalPanel = showTactics ? <TacticalPanel moves={tactics} active={activeTactic}
    inCheck={board.position.in_check} disabled={locked}
    onSelect={uci => setTacticalHint(activeTactic === uci ? null : { fen: board.fen, uci })}
    onPlay={board.playUci} /> : null;
  const liveRoom = room?.your_color && !room.waiting && board.connected && !board.reviewing;
  const turnContext = liveRoom && !gameFinished && !requester
    ? room.your_color === (whiteTurn ? 'white' : 'black') ? 'Ваш ход' : 'Ход соперника'
    : null;
  const selectedAction = board.position.history.find(entry => entry.index === board.position.history_index);
  const highlightedSquares = preview
    ? preview.previousMove ? [preview.previousMove.slice(0, 2), preview.previousMove.slice(2, 4)] : []
    : board.reviewing ? [selectedAction?.from, selectedAction?.to].filter((square): square is string => !!square) : [];
  return <main className="py-4 sm:py-8 md:py-12">
    <div className="mx-auto mb-3 max-w-[960px]"><NavLink href={roomId ? '/friends' : '/training'} className="inline-flex items-center gap-2 text-sm opacity-65 hover:opacity-100"><ArrowLeft size={16} />{roomId ? 'Мои игры' : 'Режимы тренировки'}</NavLink>{!roomId && <h1 className="mt-4 text-3xl font-semibold">{GAME_MODES[mode].label}</h1>}</div>
    {room && <RoomBanner room={room} connected={board.connected} onReconnect={board.reconnect} />}
    <div className="mx-auto grid max-w-[960px] items-start gap-3 sm:gap-6 lg:grid-cols-[minmax(0,600px)_320px]">
      <section aria-label="Шахматная доска" className="mx-auto w-full max-w-[600px] min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
          <span className="hidden text-sm sm:block">{roomId ? GAME_MODES[board.position.mode].label : 'Тренировка'}</span>
          {preview ? <div role="status" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#8da694] bg-muted px-3 py-2 text-sm text-primary sm:ml-auto sm:w-auto">
            <span className="font-semibold">Предпросмотр дебюта · {preview.ply} / {preview.line.uci.length}</span>
            <Button size="sm" variant="outline" onClick={openingBook.exitPreview}>К партии</Button>
          </div> : <div role="status" className={`flex min-h-10 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 text-sm sm:ml-auto sm:w-auto ${whiteTurn || gameFinished ? 'border-[#6a8878] bg-white text-[#182b23]' : 'border-[#243c30] bg-[#243c30] text-white'}`}>
            {!gameFinished && <span aria-hidden="true" className={`size-3 rounded-full border ${whiteTurn ? 'border-[#496657] bg-white' : 'border-white bg-[#0f1c15]'}`} />}
            <span className="font-semibold">{gameFinished ? 'Партия завершена' : turnText}</span>
            {turnContext && <span className="text-xs opacity-85">· {turnContext}</span>}
            {!gameFinished && board.position.in_check && <span className="ml-auto rounded-full bg-[#fae5e3] px-2 py-0.5 text-xs font-semibold text-[#8e2323]">Шах</span>}
          </div>}
        </div>
        <TrainingChessboard
          fen={preview?.fen ?? board.fen} connected={board.connected} pending={locked} orientation={room?.your_color ?? 'white'}
          streaks={!preview ? stats?.pieces : undefined} announcement={!preview && !board.reviewing ? board.announcement : null}
          highlightedSquares={highlightedSquares} restoreSquares={restoreSquares}
          castlingRookSquares={locked ? [] : board.castlingMoves.filter(move => move.uci.slice(0, 2) === board.selectedSquare).map(move => move.rookSquare)}
          legalMoves={preview ? [] : board.legalMoves} selectedSquare={preview ? null : board.selectedSquare}
          dangerMoves={preview ? [] : board.position.danger_moves} checkedKing={preview ? null : board.position.checked_king}
          captureMoves={preview ? [] : board.position.capture_moves}
          openingHint={board.connected && !locked ? activeTactic ?? openingBook.next?.uci : undefined}
          onSelectSquare={square => { if (!preview) board.selectSquare(square); }}
          onSelectionChange={square => { if (!preview) board.setSelectedSquare(square); }}
          onMove={(source, target) => !preview && board.move(source, target)}
        />
        {!cardMode && board.connected && !locked && board.castlingMoves.length > 0 && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Рокировка">
          {board.castlingMoves.map(move => <Button key={move.uci} variant="outline" size="sm" onClick={() => board.move(move.uci.slice(0, 2), move.uci.slice(2, 4))}>{move.label}</Button>)}
        </div>}
        {stats && !gameFinished && !preview && !board.reviewing && <details className="mt-3 rounded-xl border border-border bg-white/40 p-3 sm:p-4">
          <summary className="cursor-pointer text-sm font-medium text-primary"><Activity size={17} className="mr-1.5 inline align-text-bottom" /> График партии</summary>
          <div className="mt-3"><MaterialGraph points={stats.material} cardMode={cardMode} /></div>
        </details>}
        {cardMode && <RestorePieces options={board.position.restore_options} selectedRole={restoreRole}
          disabled={!board.connected || locked} onSelect={board.selectRestoreRole} />}
      </section>
      <div className="mx-auto flex w-full min-w-0 max-w-[600px] flex-col lg:pt-9">
        <BoardControls
          connected={board.connected} pending={board.pending || !!preview} allowReset={!roomId}
          canUndo={board.canUndo} canRedo={board.canRedo}
          takeback={roomId ? { enabled: !!board.position.room?.can_request_takeback && !board.reviewing, request: board.requestTakeback } : undefined}
          resign={!room?.finished && !board.position.outcome ? { enabled: canResign, request: () => setResignOpen(true) } : undefined}
          onUndo={board.undo} onRedo={board.redo} onReset={board.reset}
        />
        {requester && <section aria-label="Возврат хода" className="mb-3 rounded-xl border border-border bg-muted p-3">
          <p role="status" className="text-sm font-medium">{requestedByMe ? 'Ждём ответа соперника' : cardMode ? 'Соперник просит вернуть последний ход' : 'Соперник просит отменить свой последний ход'}</p>
          {!cardMode && <p className="mt-1 text-xs opacity-70">При согласии будет отменён этот ход и последующие ходы.</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {requestedByMe
              ? <Button size="sm" variant="outline" className="h-11 sm:h-8" disabled={!board.connected || board.pending} onClick={board.cancelTakeback}>Отменить запрос</Button>
              : <>
                <Button size="sm" className="h-11 sm:h-8" disabled={!board.connected || board.pending} onClick={() => board.respondTakeback(true)}>Согласиться</Button>
                <Button size="sm" variant="outline" className="h-11 sm:h-8" disabled={!board.connected || board.pending} onClick={() => board.respondTakeback(false)}>Отклонить</Button>
              </>}
          </div>
        </section>}
        {stats && gameFinished && board.position.outcome && <section className="mb-4 rounded-xl border border-[#8da694] bg-[#e7eee2] p-4">
          <p role="status" className="font-semibold">{board.position.outcome}</p>
          <Button className="mt-3 w-full" onClick={() => setStatsOpen(true)}><BarChart3 size={18} /> Статистика матча</Button>
        </section>}
        {board.error && <p role="alert" className="mb-3 text-sm text-[#a32626]">{board.error}</p>}
        {tactics.length > 0 && tacticalPanel}
        {!cardMode && <OpeningPanel book={{ ...openingBook, select: line => { openingBook.select(line); setTacticalHint(null); } }} canAct={board.connected && !locked} whiteTurn={whiteTurn}
          onMove={uci => { if (!preview) board.playUci(uci); }}
          onClearSquare={() => board.setSelectedSquare(null)} />}
        {tactics.length === 0 && tacticalPanel}
        <div className="order-1 lg:order-0">
          <MoveHistory entries={board.position.history} currentIndex={board.position.history_index} lastIndex={board.position.history_length}
            reviewing={board.reviewing} disabled={!board.connected || board.pending || !!preview} onSelect={board.seek} onReturn={board.returnToLatest} />
        </div>
        {cardMode ? <div className="mb-3 lg:mb-0">
          <CardPanel position={board.position} disabled={!board.connected || locked} onDraw={board.drawCard} onRedraw={board.redrawCard} onEndSeries={board.endSeries} />
        </div> : !stats && board.position.outcome && <p role="status" className="mb-3 rounded-xl border border-border bg-muted p-4 font-medium">{board.position.outcome}</p>}
        <div className="order-2"><CapturedPieces pieces={board.position.captured_pieces} /></div>
      </div>
    </div>
    {statsOpen && stats && gameFinished && board.position.outcome && <MatchStatistics stats={stats} cardMode={cardMode} outcome={board.position.outcome} onClose={() => setStatsOpen(false)} />}
    {board.promotionMoves.length > 0 && <PromotionDialog moves={board.promotionMoves} whiteTurn={whiteTurn} onSelect={board.promote} onCancel={board.cancelPromotion} />}
    {board.confirmation && <CheckMoveDialog forfeitedMoves={board.confirmation.forfeited_moves} reason={board.confirmation.reason} onConfirm={board.confirmMove} onCancel={board.cancelMove} />}
    {resignOpen && canResign && <ResignDialog color={resignColor} onCancel={() => setResignOpen(false)} onConfirm={() => { board.resign(); setResignOpen(false); }} />}
  </main>;
}
