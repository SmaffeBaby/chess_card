import { defaultPieces } from 'react-chessboard';
import { PIECE_NAMES } from '@/constants/cards';

export function CapturedPieces({ pieces }: { pieces: string[] }) {
  return <section aria-label="Съедены" className="mt-4 rounded-2xl border border-border bg-white/40 p-5">
    <h2 className="text-lg font-semibold">Съедены</h2>
    <div aria-live="polite" className="mt-4 space-y-4">
      {([['w', 'Белые'], ['b', 'Чёрные']] as const).map(([color, label]) => {
        const captured = pieces.filter(piece => piece.startsWith(color));
        return <div key={color}>
          <h3 className="mb-2 text-sm opacity-70">{label} · {captured.length}</h3>
          {captured.length ? <ul aria-label={`Съеденные фигуры: ${label.toLowerCase()}`} className="flex flex-wrap gap-1">
            {captured.map((piece, index) => {
              const Piece = defaultPieces[piece];
              const name = PIECE_NAMES[piece[1].toLowerCase()];
              return <li key={`${piece}-${index}`} title={name} aria-label={name} className="h-9 w-9 rounded-md bg-muted/50 p-0.5">
                {Piece && <Piece svgStyle={{ width: '100%', height: '100%' }} />}
              </li>;
            })}
          </ul> : <p className="text-sm opacity-50">Нет потерь</p>}
        </div>;
      })}
    </div>
  </section>;
}
