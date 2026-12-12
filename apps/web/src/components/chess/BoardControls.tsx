import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BoardControlsProps {
  connected: boolean;
  pending: boolean;
  canUndo: boolean;
  canRedo: boolean;
  message: string;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
}

export function BoardControls({ connected, pending, canUndo, canRedo, message, onUndo, onRedo, onReset }: BoardControlsProps) {
  return <div className="mt-5 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2" role="group" aria-label="История ходов">
        <Button variant="outline" size="sm" disabled={!connected || pending || !canUndo} onClick={onUndo}><ChevronLeft size={16} /> Назад</Button>
        <Button variant="outline" size="sm" disabled={!connected || pending || !canRedo} onClick={onRedo}>Вперёд <ChevronRight size={16} /></Button>
      </div>
      <Button variant="outline" size="sm" disabled={!connected || pending} onClick={onReset}><RotateCcw size={14} /> Сбросить</Button>
    </div>
    <p aria-live="polite" className="text-sm opacity-75">{message}</p>
  </div>;
}
