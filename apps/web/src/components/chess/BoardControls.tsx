import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BoardControlsProps {
  connected: boolean;
  allowReset?: boolean;
  pending: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
}

export function BoardControls({ connected, allowReset = true, pending, canUndo, canRedo, onUndo, onRedo, onReset }: BoardControlsProps) {
  return <div className="mb-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2" role="group" aria-label="История ходов">
        <Button className="gap-1 px-2" variant="outline" size="sm" disabled={!connected || pending || !canUndo} onClick={onUndo}><ChevronLeft size={16} /> Назад</Button>
        <Button className="gap-1 px-2" variant="outline" size="sm" disabled={!connected || pending || !canRedo} onClick={onRedo}>Вперёд <ChevronRight size={16} /></Button>
      </div>
      {allowReset && <Button className="gap-1 px-2" variant="outline" size="sm" disabled={!connected || pending} onClick={onReset}><RotateCcw size={14} /> Сбросить</Button>}
    </div>
  </div>;
}
