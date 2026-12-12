import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { RoomInfo } from '@/types/rooms';
export function RoomBanner({ room, connected, onReconnect }: { room: RoomInfo; connected: boolean; onReconnect: () => void }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const link = `${location.origin}/game/${room.id}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setError(false); }
    catch { setError(true); }
  }
  return <section aria-label="Комната игры" className="mx-auto mb-7 max-w-[960px] rounded-2xl border border-border bg-white/40 p-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><h1 className="break-words text-xl font-semibold">{room.white_name || 'Ждём игрока'} <span className="font-normal opacity-40">×</span> {room.black_name || 'Ждём игрока'}</h1><p className="mt-2 text-sm opacity-65">Вы играете {room.your_color === 'white' ? 'белыми' : 'чёрными'} · {room.finished ? 'Партия завершена' : room.waiting ? 'Ожидаем, когда друг присоединится' : 'Игра с другом'}</p></div>
      <div className="flex flex-wrap gap-2">{!connected && <Button size="sm" variant="outline" onClick={onReconnect}>Переподключиться</Button>}<Button size="sm" variant="outline" onClick={() => void copy()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Ссылка скопирована' : 'Пригласить друга'}</Button></div>
    </div>
    <label className="mt-4 block text-xs opacity-65">ID игры<input aria-label="ID игры" readOnly value={room.id} onClick={event => event.currentTarget.select()} className="mt-1 w-full border-0 bg-transparent font-mono text-xs focus-visible:outline-2 focus-visible:outline-primary" /></label>
    {error && <p className="mt-2 break-all text-xs">Скопируйте ссылку: {link}</p>}
  </section>;
}
