import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

const pieces: Record<string, { label: string; white: string; black: string }> = {
  q: { label: 'Ферзь', white: '♕', black: '♛' },
  r: { label: 'Ладья', white: '♖', black: '♜' },
  b: { label: 'Слон', white: '♗', black: '♝' },
  n: { label: 'Конь', white: '♘', black: '♞' },
};

export function PromotionDialog({ moves, whiteTurn, onSelect, onCancel }: { moves: string[]; whiteTurn: boolean; onSelect: (uci: string) => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onCancel(); }} aria-labelledby="promotion-title" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <h2 id="promotion-title" className="text-xl font-semibold">Превращение пешки</h2>
    <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {Object.entries(pieces).map(([role, piece]) => {
        const uci = moves.find(move => move.endsWith(role));
        return uci && <button key={role} type="button" className="rounded-xl border border-border p-3 text-center hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary" onClick={() => onSelect(uci)}><span aria-hidden="true" className="block text-4xl">{whiteTurn ? piece.white : piece.black}</span><span className="mt-2 block text-sm">{piece.label}</span></button>;
      })}
    </div>
    <Button className="mt-5 w-full" variant="outline" onClick={onCancel}>Отмена</Button>
  </dialog>;
}
