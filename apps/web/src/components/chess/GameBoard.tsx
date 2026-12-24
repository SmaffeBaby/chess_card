import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Activity, ArrowLeft, BarChart3 } from 'lucide-react';
import { NavLink } from '@/components/ui/NavLink';
import { RoomBanner } from '@/components/rooms/RoomBanner';
import type { RoomInfo } from '@/types/rooms';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { MobileCardControls } from '@/components/cards/MobileCardControls';
import { HandOverlay } from '@/components/cards/HandOverlay';
import { CardPanel } from '@/components/cards/CardPanel';
import { MoveHistory } from '@/components/chess/MoveHistory';
import { OpeningPanel } from '@/components/chess/OpeningPanel';
import { TacticalPanel } from '@/components/chess/TacticalPanel';
import { GameBoardTabs } from '@/components/chess/GameBoardTabs';
import type { GameBoardTab } from '@/components/chess/GameBoardTabs';
import { BoardControls, HistoryNavigation } from '@/components/chess/BoardControls';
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
  const boardSection = useRef<HTMLElement>(null);
  const [graphStep, setGraphStep] = useState<number | null>(null);
  const [mobileTab, setMobileTab] = useState<GameBoardTab | null>(initialRoom?.waiting ? 'game' : null);
  const preview = openingBook.preview;
  const cardMode = board.position.mode !== 'classic';
  const handMode = board.position.mode === '7hands';
  const [hiddenHandKey, setHiddenHandKey] = useState<string | null>(null);
  const stats = board.position.classic_stats;
  const room = board.position.room ?? initialRoom;
  const requester = board.position.room?.takeback_requested_by;
  const requestedByMe = requester === room?.your_color;
  const locked = !!preview || board.pending || board.reviewing || (!!roomId && !board.position.room?.can_act);
  const restoreRole = board.connected && !locked ? board.selectedRestoreRole : null;
  const restoreSquares = board.position.restore_options.filter(option => option.role === restoreRole).map(option => option.square);
  const whiteTurn = board.fen.split(' ')[1] === 'w';
  const turnColor = whiteTurn ? 'white' : 'black';
  const hand = board.position.player_hands?.[turnColor];
  const handKey = `${turnColor}-${board.position.history_index}-${hand?.cards.map(card => `${card.rank}${card.suit}`).join(',')}`;
  const selectHand = handMode && board.connected && !board.reviewing && !preview && !board.position.active_card && !board.position.outcome
    && !!hand?.cards.length && (!roomId || !!board.position.room?.can_act);
  const showHand = selectHand && hiddenHandKey !== handKey;
  const turnText = whiteTurn ? 'Ход белых' : 'Ход чёрных';
  const modeLabel = mode === 'classic' ? 'Классика' : GAME_MODES[mode].label;
  const panelClass = (tab: GameBoardTab) => mobileTab === tab ? 'block' : 'hidden lg:block';
  const gameFinished = !board.reviewing && (room?.finished || board.position.outcome);
  const canResign = board.connected && !board.pending && !preview && !board.reviewing
    && !board.position.outcome && !room?.finished && (!roomId || (!!room?.your_color && !room.waiting));
  const resignColor = room?.your_color ?? (whiteTurn ? 'white' : 'black');
  useEffect(() => { if (!canResign) setResignOpen(false); }, [canResign]);
  useEffect(() => {
    if (!board.pending && graphStep !== null && graphStep !== board.position.history_index) setGraphStep(null);
  }, [board.pending, graphStep, board.position.history_index]);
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
  const graphNavigationDisabled = !board.connected || board.pending || !!preview;
  function openGraphStep(index: number) {
    if (graphNavigationDisabled || !board.seek(index)) return;
    setGraphStep(index);
    if (selectHand && index === board.position.history_index) setHiddenHandKey(handKey);
    setStatsOpen(false);
    setMobileTab('history');
    requestAnimationFrame(() => boardSection.current?.scrollIntoView({ block: 'start' }));
  }
  const graphNavigation = { history: board.position.history, onOpenStep: openGraphStep, stepDisabled: graphNavigationDisabled };
  const highlightedSquares = preview
    ? preview.previousMove ? [preview.previousMove.slice(0, 2), preview.previousMove.slice(2, 4)] : []
    : board.reviewing || graphStep === board.position.history_index ? [selectedAction?.from, selectedAction?.to].filter((square): square is string => !!square) : [];
  return <main className="game-board-page pb-4 lg:py-12">
    <div className="mx-auto mb-3 hidden max-w-[960px] lg:block"><NavLink href={roomId ? '/friends' : '/training'} className="inline-flex items-center gap-2 text-sm opacity-65 hover:opacity-100"><ArrowLeft size={16} />{roomId ? 'Мои игры' : 'Режимы тренировки'}</NavLink>{!roomId && <h1 className="mt-4 text-3xl font-semibold">{GAME_MODES[mode].label}</h1>}</div>
    {room && <div className="hidden lg:block"><RoomBanner room={room} connected={board.connected} onReconnect={board.reconnect} /></div>}
    <div className="game-board-layout mx-auto grid max-w-[960px] items-start gap-2 lg:gap-6 lg:grid-cols-[minmax(0,600px)_320px]">
      <section ref={boardSection} aria-label="Шахматная доска" className="mx-auto w-full max-w-[600px] min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 lg:mb-4 lg:gap-2">
          <NavLink href={roomId ? '/friends' : '/training'} aria-label={roomId ? 'Мои игры' : 'Режимы тренировки'} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg pr-1 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-primary lg:hidden"><ArrowLeft size={20} />{modeLabel}</NavLink>
          <span className="hidden text-sm lg:block">{roomId ? GAME_MODES[board.position.mode].label : 'Тренировка'}</span>
          {preview ? <div role="status" className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-1 rounded-xl border border-[#8da694] bg-muted px-2 py-1.5 text-xs text-primary lg:ml-auto lg:flex-none lg:gap-2 lg:px-3 lg:py-2 lg:text-sm">
            <span className="font-semibold">Предпросмотр дебюта · {preview.ply} / {preview.line.uci.length}</span>
            <Button size="sm" variant="outline" onClick={openingBook.exitPreview}>К партии</Button>
          </div> : <div role="status" className={`flex min-h-10 min-w-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 rounded-xl border px-2 py-1.5 text-xs lg:ml-auto lg:gap-x-2 lg:gap-y-1 lg:px-3 lg:py-2 lg:text-sm ${whiteTurn || gameFinished ? 'border-[#6a8878] bg-white text-[#182b23]' : 'border-[#243c30] bg-[#243c30] text-white'}`}>
            {!gameFinished && <span aria-hidden="true" className={`size-3 rounded-full border ${whiteTurn ? 'border-[#496657] bg-white' : 'border-white bg-[#0f1c15]'}`} />}
            <span className="font-semibold">{gameFinished ? 'Партия завершена' : room?.waiting ? 'Ожидаем друга' : board.reviewing ? 'Просмотр ходов' : turnText}</span>
            {turnContext && <span className="text-xs opacity-85">· {turnContext}</span>}
            {!gameFinished && board.position.in_check && <span className="ml-auto rounded-full bg-[#fae5e3] px-2 py-0.5 text-xs font-semibold text-[#8e2323]">Шах</span>}
          </div>}
        </div>
        <div className="game-board-surface @container relative isolate -mx-3 sm:mx-0">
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
          {showHand && hand && <HandOverlay key={handKey} hand={hand} turn={turnColor} queenRestoreUsed={board.position.queen_restore_used} pending={board.pending} error={board.error}
            onExchange={board.exchangeHand} onPlay={board.playHandCard} onHide={() => setHiddenHandKey(handKey)} />}
          {handMode && !board.reviewing && !preview && board.position.active_card && selectedAction?.kind === 'draw' && <div key={board.position.history_index} aria-hidden="true" className="hand-played pointer-events-none absolute inset-0 z-20 grid place-items-center sm:rounded-xl bg-[#12251d]/75">
            <PlayingCard card={board.position.active_card} responsive />
          </div>}
        </div>
        {selectHand && !showHand && <Button className="mt-3 hidden w-full lg:flex" onClick={() => setHiddenHandKey(null)}>Открыть руку · {hand?.count}</Button>}
        {board.reviewing && <Button variant="outline" className="mt-2 h-11 w-full lg:hidden" disabled={!board.connected || board.pending} onClick={board.returnToLatest}>К последней позиции</Button>}
        {room && !board.connected && <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-xs lg:hidden"><span>Нет соединения</span><Button variant="outline" size="sm" className="h-10" onClick={board.reconnect}>Переподключиться</Button></div>}
        {gameFinished && board.position.outcome && <p role="status" className="mt-2 rounded-xl border border-[#8da694] bg-[#e7eee2] p-3 text-sm font-semibold lg:hidden">{board.position.outcome}</p>}
        {!cardMode && board.connected && !locked && board.castlingMoves.length > 0 && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Рокировка">
          {board.castlingMoves.map(move => <Button key={move.uci} variant="outline" size="sm" onClick={() => board.move(move.uci.slice(0, 2), move.uci.slice(2, 4))}>{move.label}</Button>)}
        </div>}
        {stats && !gameFinished && !preview && !board.reviewing && <details className="mt-3 hidden rounded-xl border border-border bg-white/40 p-3 sm:p-4 lg:block">
          <summary className="cursor-pointer text-sm font-medium text-primary"><Activity size={17} className="mr-1.5 inline align-text-bottom" /> График партии</summary>
          <div className="mt-3"><MaterialGraph points={stats.material} cardMode={cardMode} {...graphNavigation} /></div>
        </details>}
        {cardMode && <RestorePieces options={board.position.restore_options} selectedRole={restoreRole}
          disabled={!board.connected || locked} onSelect={board.selectRestoreRole} />}
      </section>
      <div className="mx-auto flex w-full min-w-0 max-w-[600px] flex-col gap-2 lg:gap-0 lg:pt-9">
        {cardMode && !board.reviewing && !preview && <MobileCardControls position={board.position} disabled={!board.connected || locked} showHand={showHand}
          canChooseHand={selectHand} onDraw={board.drawCard} onShowHand={() => setHiddenHandKey(null)} onRedraw={board.redrawCard} onEndSeries={board.endSeries} />}
        {requester && <section aria-label="Возврат хода" className="rounded-xl border border-border bg-muted p-3 lg:order-1 lg:mb-3">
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
        {board.error && <p role="alert" className="text-sm text-[#a32626] lg:order-1 lg:mb-3">{board.error}</p>}
        <GameBoardTabs cardMode={cardMode} active={mobileTab} onSelect={setMobileTab} statsAvailable={!!stats} />
        <div id="game-panel-game" className={`${panelClass('game')} order-1 lg:order-0`}>
          <div className="lg:hidden">{room && <RoomBanner room={room} connected={board.connected} onReconnect={board.reconnect} />}</div>
          <BoardControls desktopHistory
            connected={board.connected} pending={board.pending || !!preview} allowReset={!roomId}
            canUndo={board.canUndo} canRedo={board.canRedo}
            takeback={roomId ? { enabled: !!board.position.room?.can_request_takeback && !board.reviewing, request: board.requestTakeback } : undefined}
            resign={!room?.finished && !board.position.outcome ? { enabled: canResign, request: () => setResignOpen(true) } : undefined}
            onUndo={board.undo} onRedo={board.redo} onReset={board.reset}
          />
        </div>
        <div id="game-panel-stats" className={`${panelClass('stats')} order-1 lg:order-2`}>
          {stats && <>
            <section className="rounded-xl border border-border bg-white/55 p-3 lg:hidden">
              <Button className="mb-3 h-11 w-full" onClick={() => setStatsOpen(true)}><BarChart3 size={18} /> Полная статистика</Button>
              <MaterialGraph points={stats.material} cardMode={cardMode} {...graphNavigation} />
            </section>
            {!gameFinished && <Button variant="outline" className="mb-3 hidden w-full lg:flex" onClick={() => setStatsOpen(true)}><BarChart3 size={18} /> Статистика матча</Button>}
            {gameFinished && board.position.outcome && <section className="mb-4 hidden rounded-xl border border-[#8da694] bg-[#e7eee2] p-4 lg:block">
              <p role="status" className="font-semibold">{board.position.outcome}</p>
              <Button className="mt-3 w-full" onClick={() => setStatsOpen(true)}><BarChart3 size={18} /> Статистика матча</Button>
            </section>}
          </>}
        </div>
        {!cardMode && <div id="game-panel-tools" className={`${panelClass('tools')} order-1 lg:order-3`}>
          {tactics.length > 0 && tacticalPanel}
          <OpeningPanel book={{ ...openingBook, select: line => { openingBook.select(line); setTacticalHint(null); } }} canAct={board.connected && !locked} whiteTurn={whiteTurn}
            onMove={uci => { if (!preview) board.playUci(uci); }}
            onClearSquare={() => board.setSelectedSquare(null)} />
          {tactics.length === 0 && tacticalPanel}
        </div>}
        <div id="game-panel-history" className={`${panelClass('history')} order-1 lg:order-4`}>
          <HistoryNavigation connected={board.connected} pending={board.pending || !!preview} canUndo={board.canUndo} canRedo={board.canRedo} onUndo={board.undo} onRedo={board.redo} reviewingRoom={!!roomId} className="mb-2 lg:hidden" />
          <MoveHistory entries={board.position.history} currentIndex={board.position.history_index} lastIndex={board.position.history_length}
            reviewing={board.reviewing} disabled={!board.connected || board.pending || !!preview} onSelect={board.seek} onReturn={board.returnToLatest} />
        </div>
        {cardMode && <div id="game-panel-tools" className={`${panelClass('tools')} order-1 lg:order-5`}>
          <CardPanel position={board.position} disabled={!board.connected || locked} onDraw={board.drawCard} onRedraw={board.redrawCard} onEndSeries={board.endSeries} />
        </div>}
        <div id="game-panel-captured" className={`${panelClass('game')} order-2 lg:order-6`}><CapturedPieces pieces={board.position.captured_pieces} /></div>
        {!stats && board.position.outcome && <p role="status" className="mb-3 hidden rounded-xl border border-border bg-muted p-4 font-medium lg:order-2 lg:block">{board.position.outcome}</p>}
      </div>
    </div>
    {statsOpen && stats && <MatchStatistics stats={stats} cardMode={cardMode} outcome={board.position.outcome} startedAt={roomId ? (room?.started_at ? Date.parse(room.started_at) : null) : board.trainingStartedAt} finishedAt={roomId ? (room?.finished_at ? Date.parse(room.finished_at) : null) : board.trainingFinishedAt} timingEstimated={room?.timing_estimated} shuffleCount={board.position.shuffle_count} playerDecks={board.position.player_decks} {...graphNavigation} onClose={() => setStatsOpen(false)} />}
    {board.promotionMoves.length > 0 && <PromotionDialog moves={board.promotionMoves} whiteTurn={whiteTurn} onSelect={board.promote} onCancel={board.cancelPromotion} />}
    {board.confirmation && <CheckMoveDialog forfeitedMoves={board.confirmation.forfeited_moves} reason={board.confirmation.reason} onConfirm={board.confirmMove} onCancel={board.cancelMove} />}
    {resignOpen && canResign && <ResignDialog color={resignColor} onCancel={() => setResignOpen(false)} onConfirm={() => { board.resign(); setResignOpen(false); }} />}
  </main>;
}
