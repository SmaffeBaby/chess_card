import { useState } from 'react';
import { ArrowRight, Shield, Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TacticalMove } from '@/types/training';

const LABELS: Record<TacticalMove['kind'], string> = {
  mate: 'Мат в один ход', check: 'Шах', capture: 'Взятие', escape: 'Защита от шаха',
};
const PIECES: Record<string, string> = { p: 'пешки', n: 'коня', b: 'слона', r: 'ладьи', q: 'ферзя' };

interface TacticalPanelProps {
  moves: TacticalMove[];
  active: string | null;
  inCheck: boolean;
  disabled: boolean;
  onSelect: (uci: string) => void;
  onPlay: (uci: string) => void;
}

export function TacticalPanel({ moves, active, inCheck, disabled, onSelect, onPlay }: TacticalPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? moves : moves.slice(0, 4);
  return <section aria-label="Тактика за чёрных" className="mb-4 space-y-3 rounded-2xl border border-border bg-white/40 p-4 sm:p-5">
    <h2 className="flex items-center gap-2 text-lg font-semibold">{inCheck ? <Shield size={19} className="text-primary" /> : <Swords size={19} className="text-primary" />} Тактика за чёрных</h2>
    {inCheck && <p className="text-sm font-medium text-[#a32626]">Король под шахом. Доступные ответы</p>}
    {moves.length === 0 ? <p className="text-sm leading-relaxed opacity-65">В этой позиции нет немедленных шахов и взятий.</p> : <>
      <ul className="divide-y divide-border">
        {visible.map(move => {
          const selected = active === move.uci;
          const label = move.kind === 'capture' && move.capture ? `Взятие ${PIECES[move.capture] ?? 'фигуры'}` : LABELS[move.kind];
          const coordinate = `${move.uci.slice(0, 2)} → ${move.uci.slice(2, 4)}${move.uci.length > 4 ? `=${move.uci[4].toUpperCase()}` : ''}`;
          return <li key={move.uci} className="py-1.5">
            <button type="button" disabled={disabled} aria-pressed={selected} onClick={() => onSelect(move.uci)} className={`group flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 ${selected ? 'bg-muted' : ''}`}>
              <span className="min-w-0 flex-1"><span className={`block text-sm font-medium ${move.kind === 'mate' ? 'text-primary' : ''}`}>{label}</span><span className="mt-0.5 block font-mono text-xs opacity-70">{coordinate}</span>{move.recapturable && <span className="mt-1 block text-xs text-[#a32626]">Возможен ответный удар по фигуре</span>}</span>
              <ArrowRight size={15} className="shrink-0 text-primary opacity-55" />
            </button>
            {selected && <Button size="sm" className="mt-1 w-full" disabled={disabled} onClick={() => onPlay(move.uci)}>Сделать тактический ход</Button>}
          </li>;
        })}
      </ul>
      {moves.length > 4 && <Button size="sm" variant="outline" className="w-full" onClick={() => setExpanded(value => !value)}>{expanded ? 'Свернуть' : `Все ходы · ${moves.length}`}</Button>}
    </>}
  </section>;
}
