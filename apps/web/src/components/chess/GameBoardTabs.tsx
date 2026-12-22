import { BarChart3, BookOpen, ClipboardList, Layers, Settings } from 'lucide-react';

export type GameBoardTab = 'tools' | 'history' | 'stats' | 'game';

export function GameBoardTabs({ cardMode, active, onSelect, statsAvailable }: {
  cardMode: boolean;
  active: GameBoardTab | null;
  onSelect: (tab: GameBoardTab | null) => void;
  statsAvailable: boolean;
}) {
  const tabs = [
    { id: 'tools', label: cardMode ? 'Карты' : 'Дебюты', Icon: cardMode ? Layers : BookOpen },
    { id: 'history', label: 'Ходы', Icon: ClipboardList },
    { id: 'stats', label: 'Статистика', Icon: BarChart3, disabled: !statsAvailable },
    { id: 'game', label: 'Партия', Icon: Settings },
  ] as const;

  return <nav aria-label="Разделы партии" className="game-board-tabs grid grid-cols-4 gap-1 rounded-xl border border-border bg-white/70 p-1 lg:hidden">
    {tabs.map(tab => {
      const expanded = active === tab.id;
      return <button key={tab.id} type="button" aria-expanded={expanded} aria-controls={tab.id === 'game' ? 'game-panel-game game-panel-captured' : `game-panel-${tab.id}`}
        disabled={'disabled' in tab && tab.disabled} onClick={() => onSelect(expanded ? null : tab.id)}
        className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40 ${expanded ? 'bg-primary text-white' : 'text-[#42574a] hover:bg-muted'}`}>
        <tab.Icon size={19} strokeWidth={1.8} />{tab.label}
      </button>;
    })}
  </nav>;
}
