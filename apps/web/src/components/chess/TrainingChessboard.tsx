import { Skull, Sword } from 'lucide-react';
import { Chessboard } from 'react-chessboard';
import { KillAnnouncement, StreakMarker } from '@/components/chess/KillStreak';
import type { CaptureEvent, PieceStats } from '@/types/training';
import { findLegalMove, getSquareStyles } from '@/utils/chess';

interface TrainingChessboardProps {
  fen: string;
  orientation?: 'white' | 'black';
  connected: boolean;
  pending: boolean;
  legalMoves: string[];
  selectedSquare: string | null;
  dangerMoves: string[];
  captureMoves: string[];
  highlightedSquares: string[];
  restoreSquares: string[];
  castlingRookSquares: string[];
  checkedKing: string | null;
  openingHint?: string;
  streaks?: PieceStats[];
  announcement?: CaptureEvent | null;
  onSelectSquare: (square: string) => void;
  onSelectionChange: (square: string | null) => void;
  onMove: (source: string, target: string) => boolean;
}

export function TrainingChessboard({ fen, orientation = 'white', connected, pending, legalMoves, selectedSquare, dangerMoves, captureMoves, checkedKing, highlightedSquares, restoreSquares, castlingRookSquares, openingHint, streaks = [], announcement, onSelectSquare, onSelectionChange, onMove }: TrainingChessboardProps) {
  const squareStyles = getSquareStyles(selectedSquare, legalMoves, dangerMoves, checkedKing, captureMoves, highlightedSquares);
  for (const square of castlingRookSquares) {
    squareStyles[square] = { ...squareStyles[square], boxShadow: 'inset 0 0 0 4px #496657', backgroundColor: '#c4ca77' };
  }
  const streakBySquare = new Map(streaks.filter(piece => piece.square && piece.streak >= 2).map(piece => [piece.square, piece.streak]));
  return <div className="relative overflow-hidden rounded-lg border-4 border-[#243c30] sm:rounded-xl sm:border-8 shadow-xl">
    <Chessboard options={{
      position: fen,
      boardOrientation: orientation,
      arrows: openingHint ? [{ startSquare: openingHint.slice(0, 2), endSquare: openingHint.slice(2, 4), color: '#b67c24' }] : [],
      allowDragging: connected && !pending && !restoreSquares.length,
      canDragPiece: ({ square }) => !!square && legalMoves.some(uci => uci.startsWith(square)),
      darkSquareStyle: { backgroundColor: '#78947c' },
      lightSquareStyle: { backgroundColor: '#e9e9d8' },
      squareStyles,
      squareRenderer: ({ square, children }) => {
        const uci = selectedSquare ? findLegalMove(legalMoves, selectedSquare, square) : undefined;
        const dangerous = !!uci && dangerMoves.includes(uci);
        const capture = !!uci && captureMoves.includes(uci);
        return <div className="relative h-full w-full" style={squareStyles[square]}>
          {children}
          {streakBySquare.has(square) && <StreakMarker kills={streakBySquare.get(square)!} />}
          {announcement?.square === square && <span aria-hidden="true" className="kill-square-glow pointer-events-none absolute inset-0 rounded-sm" />}
          {restoreSquares.includes(square) && <button type="button" aria-label={`Восстановить на ${square}`}
            className="absolute inset-0 z-10 grid size-full cursor-pointer place-items-center border-2 border-[#243c30]/55 bg-[#dbe6a0]/80 hover:bg-[#dbe6a0] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#243c30]"
            onClick={event => { event.stopPropagation(); onSelectSquare(square); }}>
            <span aria-hidden="true" className="size-1/4 rounded-full border-2 border-[#243c30]" />
          </button>}
          {(dangerous || capture) && <span role="img" aria-label={capture ? (dangerous ? 'Взятие: после хода фигура под боем' : 'Можно съесть фигуру') : 'После хода фигура под боем'} title={capture ? (dangerous ? 'Можно съесть фигуру, но после хода ваша фигура окажется под боем' : 'Можно съесть фигуру') : 'После хода фигура окажется под боем'} className={`pointer-events-none absolute inset-0 z-10 m-auto flex h-[45%] w-[45%] items-center justify-center rounded-full bg-[#fff4e8]/95 ${capture ? 'text-primary' : 'text-[#a32626]'}`}>
            {capture ? <Sword aria-hidden="true" className="h-[85%] w-[85%]" strokeWidth={2.5} /> : <Skull aria-hidden="true" className="h-[85%] w-[85%]" strokeWidth={2.5} />}
          </span>}
          {capture && dangerous && <span aria-hidden="true" className="pointer-events-none absolute right-0.5 top-0.5 z-20 flex h-[28%] w-[28%] items-center justify-center rounded-full bg-[#fff4e8] text-[#a32626]">
            <Skull className="h-[90%] w-[90%]" strokeWidth={2.5} />
          </span>}

        </div>;
      },
      onSquareClick: ({ square }) => onSelectSquare(square),
      onPieceDrag: ({ square }) => onSelectionChange(square),
      onPieceDragCancel: () => onSelectionChange(null),
      onPieceDrop: ({ sourceSquare, targetSquare }) => {
        if (targetSquare && connected) onMove(sourceSquare, targetSquare);
        onSelectionChange(null);
        return false;
      },
    }} />
    {announcement && <KillAnnouncement capture={announcement} />}
  </div>;
}
