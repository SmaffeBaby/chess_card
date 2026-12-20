import { ChevronLeft, ChevronRight, Flag, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BoardControlsProps {
  connected: boolean;
  allowReset?: boolean;
  pending: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  takeback?: { enabled: boolean; request: () => void };
  resign?: { enabled: boolean; request: () => void };
  onReset: () => void;
}

export function BoardControls({ connected, allowReset = true, pending, canUndo, canRedo, onUndo, onRedo, onReset, takeback, resign }: BoardControlsProps) {
  return <div className="mb-3 sm:mb-4">
    <div className={takeback ? "flex items-center justify-between gap-2" : "flex flex-wrap items-center justify-between gap-2"}>
      <div className="flex shrink-0 gap-2" role="group" aria-label={takeback ? "Просмотр истории ходов" : "История ходов"}>
        <Button className="h-11 gap-1 px-2 sm:h-8" variant="outline" size="sm" disabled={!connected || pending || !canUndo} onClick={onUndo}><ChevronLeft size={16} /> Назад</Button>
        <Button className="h-11 gap-1 px-2 sm:h-8" variant="outline" size="sm" disabled={!connected || pending || !canRedo} onClick={onRedo}>Вперёд <ChevronRight size={16} /></Button>
      </div>
      {takeback && <Button className="h-auto min-h-11 min-w-0 px-2 py-1 text-center text-xs leading-tight sm:min-h-8" variant="outline" size="sm"
        disabled={!connected || pending || !takeback.enabled} onClick={takeback.request}>Запросить возврат хода</Button>}
      {allowReset && <Button className="h-11 gap-1 px-2 sm:h-8" variant="outline" size="sm" disabled={!connected || pending} onClick={onReset}><RotateCcw size={14} /> Сбросить</Button>}
    </div>
    {resign && <div className="mt-2 flex justify-end"><Button className="h-10 gap-2 text-[#a32626] sm:h-8" variant="outline" size="sm" disabled={!resign.enabled} onClick={resign.request}><Flag size={15} /> Сдаться</Button></div>}
  </div>;
}
