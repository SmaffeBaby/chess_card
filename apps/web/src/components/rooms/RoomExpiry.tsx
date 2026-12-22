import { useEffect, useState } from 'react';
import type { RoomInfo } from '@/types/rooms';

export function RoomExpiry({ room }: { room: RoomInfo }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!room.expires_at || room.finished) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), room.waiting ? 1000 : 60000);
    return () => window.clearInterval(timer);
  }, [room.expires_at, room.finished, room.waiting]);
  if (!room.expires_at || room.finished) return null;
  const seconds = Math.max(0, Math.ceil((Date.parse(room.expires_at) - now) / 1000));
  if (seconds === 0) return <p className="mt-1 text-xs text-[#a32626]">Срок игры истёк.</p>;
  if (!room.waiting) return <p className="mt-1 text-xs opacity-65">Истечёт при бездействии {new Date(room.expires_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>;
  return <p className="mt-1 text-xs font-medium tabular-nums text-primary">Приглашение действует ещё {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>;
}
