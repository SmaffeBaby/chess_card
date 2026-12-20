import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

export function CheckMoveDialog({ forfeitedMoves, reason = 'check', onConfirm, onCancel }: {
  forfeitedMoves: number;
  reason?: 'check' | 'capture';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onCancel(); }} aria-labelledby="check-dialog-title" aria-describedby="check-dialog-description" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <h2 id="check-dialog-title" className="text-xl font-semibold">{reason === 'capture' ? 'Взять фигуру и завершить серию?' : 'Поставить шах и завершить серию?'}</h2>
    <p id="check-dialog-description" className="mt-3 leading-relaxed opacity-75">{reason === 'capture' ? 'Взятие завершит серию.' : 'Шах завершит серию.'} Оставшиеся ходы сгорят: {forfeitedMoves}. Карта уйдёт в биту, и ход перейдёт сопернику.</p>
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <Button variant="outline" onClick={onCancel} autoFocus>Выбрать другой ход</Button>
      <Button onClick={onConfirm}>{reason === 'capture' ? 'Да, взять фигуру' : 'Да, поставить шах'}</Button>
    </div>
  </dialog>;
}
