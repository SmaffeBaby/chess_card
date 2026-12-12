import { Chessboard } from 'react-chessboard';
import { getSquareStyles } from '@/utils/chess';

interface TrainingChessboardProps {
  fen: string;
  connected: boolean;
  pending: boolean;
  legalMoves: string[];
  selectedSquare: string | null;
  onSelectSquare: (square: string) => void;
  onSelectionChange: (square: string | null) => void;
  onMove: (source: string, target: string) => boolean;
}

export function TrainingChessboard({ fen, connected, pending, legalMoves, selectedSquare, onSelectSquare, onSelectionChange, onMove }: TrainingChessboardProps) {
  const squareStyles = getSquareStyles(selectedSquare, legalMoves);
  return <div className="overflow-hidden rounded-xl border-8 border-[#243c30] shadow-xl">
    <Chessboard options={{
      position: fen,
      allowDragging: connected && !pending,
      canDragPiece: ({ square }) => !!square && legalMoves.some(uci => uci.startsWith(square)),
      darkSquareStyle: { backgroundColor: '#78947c' },
      lightSquareStyle: { backgroundColor: '#e9e9d8' },
      squareStyles,
      onSquareClick: ({ square }) => onSelectSquare(square),
      onPieceDrag: ({ square }) => onSelectionChange(square),
      onPieceDragCancel: () => onSelectionChange(null),
      onPieceDrop: ({ sourceSquare, targetSquare }) => {
        if (targetSquare && connected) onMove(sourceSquare, targetSquare);
        onSelectionChange(null);
        return false;
      },
    }} />
  </div>;
}
