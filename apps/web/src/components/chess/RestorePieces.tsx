import { defaultPieces } from 'react-chessboard';
import { Button } from '@/components/ui/button';
import { PIECE_NAMES } from '@/constants/cards';
import type { RestoreOption } from '@/types/training';

export function RestorePieces({ options, selectedRole, disabled, onSelect }: {
  options: RestoreOption[];
  selectedRole: string | null;
  disabled: boolean;
  onSelect: (role: string) => void;
}) {
  if (!options.length) return null;
  const pieces = new Map(options.map(({ role, piece }) => [role, piece]));

  return <div role="group" aria-label="Восстановить фигуру" className="mt-3 flex flex-wrap items-center gap-2">
    <span className="mr-1 text-sm font-medium" role="status">
      {selectedRole ? 'Выберите подсвеченную клетку' : 'Восстановить фигуру'}
    </span>
    {[...pieces].map(([role, piece]) => {
      const Piece = defaultPieces[piece];
      return <Button key={role} type="button" variant="outline" className="size-11 p-1 aria-pressed:border-primary aria-pressed:bg-[#dfe8db]"
        aria-label={PIECE_NAMES[role]} aria-pressed={selectedRole === role} disabled={disabled} onClick={() => onSelect(role)}>
        {Piece && <span aria-hidden="true" className="size-full"><Piece svgStyle={{ width: '100%', height: '100%' }} /></span>}
      </Button>;
    })}
  </div>;
}
