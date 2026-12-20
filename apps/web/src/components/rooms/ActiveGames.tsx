import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { NavLink } from '@/components/ui/NavLink';
import { Button } from '@/components/ui/button';
import { GAME_MODES } from '@/constants/modes';
import type { RoomInfo } from '@/types/rooms';
export function ActiveGames({ rooms, loading, error, onRefresh, embedded = false }: { rooms: RoomInfo[]; loading: boolean; error: string | null; onRefresh: () => void; embedded?: boolean }) {
  return <section className={embedded ? undefined : "mt-8 rounded-2xl border border-border bg-white/40 p-5 md:p-6"} aria-label="Активные игры">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Активные игры <span className="ml-1 text-sm font-normal opacity-50">{rooms.length}</span></h2><Button variant="outline" size="sm" disabled={loading} onClick={onRefresh} aria-label="Обновить список игр"><RefreshCw size={15} /></Button></div>
    {error ? <p role="alert" className="mt-4 text-sm text-[#a32626]">{error}</p> : loading && !rooms.length ? <p className="mt-4 text-sm opacity-60">Загружаем игры…</p> : !rooms.length ? <p className="mt-4 text-sm opacity-60">Здесь появятся созданные игры и партии, к которым вы присоединились.</p> : <ul className="mt-4 divide-y divide-border">
      {rooms.map(room => <li key={room.id}><NavLink href={`/game/${room.id}`} className="flex items-center justify-between gap-3 rounded-lg py-4 transition-colors hover:bg-muted/60">
        <div className="min-w-0"><p className="break-words font-medium">{room.white_name || 'Ждём игрока'} <span className="mx-1 font-normal opacity-40">×</span> {room.black_name || 'Ждём игрока'}</p><p className="mt-1 text-xs opacity-60">{GAME_MODES[room.mode].label} · {room.waiting ? 'Ожидает друга' : 'Партия идёт'} · Вы играете {room.your_color === 'white' ? 'белыми' : 'чёрными'}</p><p className="mt-1 break-all font-mono text-[11px] opacity-40">{room.id}</p></div><ArrowUpRight size={20} className="shrink-0 opacity-50" />
      </NavLink></li>)}
    </ul>}
  </section>;
}
