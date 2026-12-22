import { ChevronLeft, ChevronRight, Flag, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BoardControlsProps {
  connected: boolean;
  allowReset?: boolean;
  desktopHistory?: boolean;
  pending: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  takeback?: { enabled: boolean; request: () => void };
  resign?: { enabled: boolean; request: () => void };
  onReset: () => void;
}

export function HistoryNavigation({ connected, pending, canUndo, canRedo, onUndo, onRedo, reviewingRoom = false, className = '' }: Pick<BoardControlsProps, 'connected' | 'pending' | 'canUndo' | 'canRedo' | 'onUndo' | 'onRedo'> & { reviewingRoom?: boolean; className?: string }) {
  return <div className={`flex shrink-0 gap-2 ${className}`} role="group" aria-label={reviewingRoom ? 'Просмотр истории ходов' : 'История ходов'}>
    <Button className="h-11 flex-1 gap-1 px-2 lg:h-8 lg:flex-none" variant="outline" size="sm" disabled={!connected || pending || !canUndo} onClick={onUndo}><ChevronLeft size={16} /> Назад</Button>
    <Button className="h-11 flex-1 gap-1 px-2 lg:h-8 lg:flex-none" variant="outline" size="sm" disabled={!connected || pending || !canRedo} onClick={onRedo}>Вперёд <ChevronRight size={16} /></Button>
  </div>;
}

export function BoardControls({ connected, allowReset = true, desktopHistory = false, pending, canUndo, canRedo, onUndo, onRedo, onReset, takeback, resign }: BoardControlsProps) {
  return <div className="mb-3 sm:mb-4">
    <div className={takeback ? "flex items-center justify-between gap-2" : "flex flex-wrap items-center justify-between gap-2"}>
      <HistoryNavigation connected={connected} pending={pending} canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} reviewingRoom={!!takeback} className={desktopHistory ? 'hidden lg:flex' : ''} />
      {takeback && <Button className="h-auto min-h-11 w-full min-w-0 px-2 py-1 text-center text-xs leading-tight lg:min-h-8 lg:w-auto" variant="outline" size="sm"
        disabled={!connected || pending || !takeback.enabled} onClick={takeback.request}>Запросить возврат хода</Button>}
      {allowReset && <Button className="h-11 w-full gap-1 px-2 lg:h-8 lg:w-auto" variant="outline" size="sm" disabled={!connected || pending} onClick={onReset}><RotateCcw size={14} /> Сбросить</Button>}
    </div>
    {resign && <div className="mt-2 flex justify-end"><Button className="h-11 w-full gap-2 text-[#a32626] lg:h-8 lg:w-auto" variant="outline" size="sm" disabled={!resign.enabled} onClick={resign.request}><Flag size={15} /> Сдаться</Button></div>}
  </div>;
}
