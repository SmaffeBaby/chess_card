import { useState } from 'react';
import { Check, Copy, Hash, Trash2 } from 'lucide-react';
import { deleteWaitingRoom } from '@/api/rooms';
import { navigate } from '@/router';
import { RoomExpiry } from '@/components/rooms/RoomExpiry';
import { Button } from '@/components/ui/button';
import { GAME_MODES } from '@/constants/modes';
import type { RoomInfo } from '@/types/rooms';

type CopyTarget = 'invite' | 'id';

export function RoomBanner({ room, connected, onReconnect }: { room: RoomInfo; connected: boolean; onReconnect: () => void }) {
  const [copied, setCopied] = useState<CopyTarget | null>(null);
  const [manualCopy, setManualCopy] = useState<CopyTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const link = `${location.origin}/game/${room.id}`;

  async function copy(target: CopyTarget) {
    setCopied(null);
    setManualCopy(null);
    try {
      await navigator.clipboard.writeText(target === 'id' ? room.id : link);
      setCopied(target);
    } catch {
      setManualCopy(target);
    }
  }

  async function remove() {
    if (!window.confirm('Удалить ожидающее приглашение?')) return;
    setDeleting(true); setDeleteError(null);
    try { await deleteWaitingRoom(room.id); navigate('/friends'); }
    catch (error) { setDeleteError(error instanceof Error ? error.message : 'Не удалось удалить игру.'); }
    finally { setDeleting(false); }
  }

  return <section aria-label="Комната игры" className="mx-auto mb-4 max-w-[960px] rounded-2xl border border-border bg-white/40 p-4 sm:mb-7 sm:p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-lg font-semibold sm:text-xl">{room.white_name || 'Ждём игрока'} <span className="font-normal opacity-40">×</span> {room.black_name || 'Ждём игрока'}</h1>
        <p className="mt-1 text-sm opacity-65">{GAME_MODES[room.mode].label} · Вы играете {room.your_color === 'white' ? 'белыми' : 'чёрными'} · {room.finished ? 'Партия завершена' : room.waiting ? 'Ожидаем, когда друг присоединится' : 'Игра с другом'}</p>
        <RoomExpiry room={room} />
      </div>
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-2 sm:flex sm:flex-wrap">
        <Button size="sm" variant="outline" className="h-11 gap-1 px-2 sm:h-8 sm:px-3" onClick={() => void copy('invite')}>
          {copied === 'invite' ? <Check size={15} /> : <Copy size={15} />} Пригласить друга
        </Button>
        <Button size="sm" variant="outline" className="h-11 gap-1 px-2 sm:h-8 sm:px-3" onClick={() => void copy('id')}>
          {copied === 'id' ? <Check size={15} /> : <Hash size={15} />} ID игры
        </Button>
        {room.waiting && room.your_color && <Button size="sm" variant="outline" className="col-span-2 h-11 text-[#a32626] sm:h-8" disabled={deleting} onClick={() => void remove()}><Trash2 size={15} /> Удалить игру</Button>}
        {!connected && <Button size="sm" variant="outline" className="col-span-2 h-11 sm:h-8" onClick={onReconnect}>Переподключиться</Button>}
      </div>
    </div>
    {deleteError && <p role="alert" className="mt-2 text-sm text-[#a32626]">{deleteError}</p>}
    <p role="status" className="text-sm text-primary empty:hidden [&:not(:empty)]:mt-2">
      {copied === 'id' ? 'ID скопирован' : copied === 'invite' ? 'Ссылка скопирована' : ''}
    </p>
    {manualCopy && <label className="mt-3 block text-sm">
      {manualCopy === 'id' ? 'Скопируйте ID игры вручную' : 'Скопируйте ссылку вручную'}
      <input key={manualCopy} readOnly autoFocus value={manualCopy === 'id' ? room.id : link}
        onFocus={event => event.currentTarget.select()}
        className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 font-mono text-base" />
    </label>}
  </section>;
}
