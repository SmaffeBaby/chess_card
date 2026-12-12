import { BoardControls } from '@/components/chess/BoardControls';
import { TrainingChessboard } from '@/components/chess/TrainingChessboard';
import { useTrainingBoard } from '@/composables/useTrainingBoard';

export function TrainingView() {
  const board = useTrainingBoard();

  return <main className="py-8 md:py-12">
    <section aria-label="Шахматная доска" className="mx-auto w-full max-w-[600px]">
      <div className="mb-4 flex justify-between text-sm">
        <span>Тренировочная доска</span>
        <span>{board.fen.split(' ')[1] === 'w' ? 'Ход белых' : 'Ход чёрных'}</span>
      </div>
      <TrainingChessboard
        fen={board.fen}
        connected={board.connected}
        pending={board.pending}
        legalMoves={board.legalMoves}
        selectedSquare={board.selectedSquare}
        onSelectSquare={board.selectSquare}
        onSelectionChange={board.setSelectedSquare}
        onMove={board.move}
      />
      <BoardControls
        connected={board.connected}
        pending={board.pending}
        canUndo={board.canUndo}
        canRedo={board.canRedo}
        message={board.message}
        onUndo={board.undo}
        onRedo={board.redo}
        onReset={board.reset}
      />
    </section>
  </main>;
}
