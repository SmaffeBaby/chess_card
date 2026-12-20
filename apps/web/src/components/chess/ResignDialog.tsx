import { useEffect, useRef } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlayerColor } from '@/types/training';

export function ResignDialog({ color, onConfirm, onCancel }: { color: PlayerColor; onConfirm: () => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onCancel(); }} aria-labelledby="resign-title" aria-describedby="resign-description" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <h2 id="resign-title" className="flex items-center gap-2 text-xl font-semibold"><Flag size={20} className="text-[#a32626]" /> Сдаться?</h2>
    <p id="resign-description" className="mt-3 leading-relaxed opacity-75">{color === 'white' ? 'Белые сдадутся, чёрные победят.' : 'Чёрные сдадутся, белые победят.'} Партия будет завершена.</p>
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <Button variant="outline" onClick={onCancel} autoFocus>Продолжить игру</Button>
      <Button className="bg-[#a32626]" onClick={onConfirm}>Сдаться</Button>
    </div>
  </dialog>;
}
