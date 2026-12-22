import { useState } from 'react';
import { ArrowUpRight, RefreshCw, Trash2 } from 'lucide-react';
import { deleteWaitingRoom } from '@/api/rooms';
import { RoomExpiry } from '@/components/rooms/RoomExpiry';
import { NavLink } from '@/components/ui/NavLink';
import { Button } from '@/components/ui/button';
import { GAME_MODES } from '@/constants/modes';
import type { RoomInfo } from '@/types/rooms';
export function ActiveGames({ rooms, loading, error, onRefresh, embedded = false }: { rooms: RoomInfo[]; loading: boolean; error: string | null; onRefresh: () => void; embedded?: boolean }) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  async function remove(id: string) {
    if (!window.confirm('Удалить ожидающее приглашение?')) return;
    setDeleting(id); setDeleteError(null);
    try { await deleteWaitingRoom(id); }
    catch (error) { setDeleteError(error instanceof Error ? error.message : 'Не удалось удалить игру.'); }
    finally { setDeleting(null); onRefresh(); }
  }
  return <section className={embedded ? undefined : "mt-8 rounded-2xl border border-border bg-white/40 p-5 md:p-6"} aria-label="Активные игры">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Активные игры <span className="ml-1 text-sm font-normal opacity-50">{rooms.length}</span></h2><Button variant="outline" size="sm" disabled={loading} onClick={onRefresh} aria-label="Обновить список игр"><RefreshCw size={15} /></Button></div>
    {deleteError && <p role="alert" className="mt-3 text-sm text-[#a32626]">{deleteError}</p>}
    {error ? <p role="alert" className="mt-4 text-sm text-[#a32626]">{error}</p> : loading && !rooms.length ? <p className="mt-4 text-sm opacity-60">Загружаем игры…</p> : !rooms.length ? <p className="mt-4 text-sm opacity-60">Здесь появятся созданные игры и партии, к которым вы присоединились.</p> : <ul className="mt-4 divide-y divide-border">
      {rooms.map(room => <li key={room.id} className="flex items-center gap-2"><NavLink href={`/game/${room.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg py-4 transition-colors hover:bg-muted/60">
        <div className="min-w-0"><p className="break-words font-medium">{room.white_name || 'Ждём игрока'} <span className="mx-1 font-normal opacity-40">×</span> {room.black_name || 'Ждём игрока'}</p><p className="mt-1 text-xs opacity-60">{GAME_MODES[room.mode].label} · {room.waiting ? 'Ожидает друга' : 'Партия идёт'} · Вы играете {room.your_color === 'white' ? 'белыми' : 'чёрными'}</p><p className="mt-1 break-all font-mono text-[11px] opacity-40">{room.id}</p><RoomExpiry room={room} /></div><ArrowUpRight size={20} className="shrink-0 opacity-50" />
      </NavLink>{room.waiting && room.your_color && <Button variant="outline" size="sm" className="h-10 shrink-0 text-[#a32626]" aria-label="Удалить ожидающую игру" title="Удалить приглашение" disabled={deleting !== null} onClick={() => void remove(room.id)}><Trash2 size={16} /></Button>}</li>)}
    </ul>}
  </section>;
}
