import { CardPanel } from '@/components/cards/CardPanel';
import { BoardControls } from '@/components/chess/BoardControls';
import { CapturedPieces } from '@/components/chess/CapturedPieces';
import { CheckMoveDialog } from '@/components/chess/CheckMoveDialog';
import { TrainingChessboard } from '@/components/chess/TrainingChessboard';
import { useTrainingBoard } from '@/composables/useTrainingBoard';

export function TrainingView() {
  const board = useTrainingBoard();
  return <main className="py-8 md:py-12">
    <div className="mx-auto grid max-w-[960px] items-start gap-6 lg:grid-cols-[minmax(0,600px)_320px]">
      <section aria-label="Шахматная доска" className="mx-auto w-full max-w-[600px] min-w-0">
        <div className="mb-4 flex justify-between gap-3 text-sm">
          <span>Карточные шахматы</span>
          <span>{board.fen.split(' ')[1] === 'w' ? 'Ход белых' : 'Ход чёрных'}{board.position.in_check ? ' · Шах' : ''}</span>
        </div>
        <TrainingChessboard
          fen={board.fen} connected={board.connected} pending={board.pending}
          legalMoves={board.legalMoves} selectedSquare={board.selectedSquare}
          dangerMoves={board.position.danger_moves} checkedKing={board.position.checked_king}
          captureMoves={board.position.capture_moves}
          onSelectSquare={board.selectSquare} onSelectionChange={board.setSelectedSquare} onMove={board.move}
        />
      </section>
      <div className="mx-auto w-full max-w-[600px] lg:pt-9">
        <BoardControls
          connected={board.connected} pending={board.pending}
          canUndo={board.canUndo} canRedo={board.canRedo}
          onUndo={board.undo} onRedo={board.redo} onReset={board.reset}
        />
        {board.error && <p role="alert" className="mb-3 text-sm text-[#a32626]">{board.error}</p>}
        <CardPanel position={board.position} disabled={!board.connected || board.pending} onDraw={board.drawCard} onRestore={board.restore} />
        <CapturedPieces pieces={board.position.captured_pieces} />
      </div>
    </div>
    {board.confirmation && <CheckMoveDialog forfeitedMoves={board.confirmation.forfeited_moves} onConfirm={board.confirmMove} onCancel={board.cancelMove} />}
  </main>;
}
