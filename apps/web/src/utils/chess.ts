import type { CSSProperties } from 'react';

export function findLegalMove(legalMoves: string[], source: string, target: string) {
  const candidates = legalMoves.filter(uci => uci.slice(0, 4) === source + target);
  // Pawns promote to a queen by default.
  return candidates.find(uci => uci.endsWith('q')) ?? candidates[0];
}

export function getSquareStyles(selectedSquare: string | null, legalMoves: string[], dangerMoves: string[] = [], checkedKing: string | null = null, captureMoves: string[] = [], highlightedSquares: string[] = []) {
  const squareStyles: Record<string, CSSProperties> = {};
  for (const square of highlightedSquares) squareStyles[square] = { backgroundColor: '#c4ca77' };
  if (selectedSquare) {
    squareStyles[selectedSquare] = { backgroundColor: '#c4ca77' };
    for (const uci of legalMoves.filter(uci => uci.startsWith(selectedSquare))) {
      squareStyles[uci.slice(2, 4)] = {
        backgroundImage: [...dangerMoves, ...captureMoves].includes(findLegalMove(legalMoves, selectedSquare, uci.slice(2, 4)) ?? '') ? undefined : 'radial-gradient(circle, rgba(24, 43, 35, 0.4) 0%, rgba(24, 43, 35, 0.4) 24%, transparent 26%)',
        boxShadow: 'inset 0 0 0 4px rgba(24, 43, 35, 0.22)',
      };
    }
  }

  if (checkedKing) squareStyles[checkedKing] = { ...squareStyles[checkedKing], backgroundColor: '#dc5a53', boxShadow: 'inset 0 0 0 4px #a32626' };
  return squareStyles;
}
