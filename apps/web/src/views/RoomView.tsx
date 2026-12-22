import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { RoomExpiry } from '@/components/rooms/RoomExpiry';
import { GameBoard } from '@/components/chess/GameBoard';
import { Button } from '@/components/ui/button';
import { NavLink } from '@/components/ui/NavLink';
import { useAuth } from '@/composables/useAuth';
import { getRoom, joinRoom } from '@/api/rooms';
import { openAuth } from '@/utils/openAuth';
import { GAME_MODES } from '@/constants/modes';
import type { RoomInfo } from '@/types/rooms';
export function RoomView({ id }: { id: string }) {
  const auth = useAuth();
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setRoom(null); setError(null);
    if (auth.user) void getRoom(id).then(room => { if (active) setRoom(room); }).catch(error => { if (active) setError(error instanceof Error ? error.message : 'Не удалось загрузить игру.'); });
    return () => { active = false; };
  }, [id, auth.user?.id, retry]);
  async function join() {
    setBusy(true); setError(null);
    try { setRoom(await joinRoom(id)); }
    catch (error) { setError(error instanceof Error ? error.message : 'Не удалось присоединиться.'); }
    finally { setBusy(false); }
  }
  if (auth.user && room?.your_color) return <GameBoard key={`${id}-${auth.user.id}`} roomId={id} initialRoom={room} mode={room.mode} />;
  return <main className="mx-auto max-w-xl py-10 md:py-16">
    <NavLink href="/friends" className="inline-flex items-center gap-2 text-sm opacity-65"><ArrowLeft size={16} /> Игры с другом</NavLink>
    <section className="mt-6 rounded-2xl border border-border bg-white/40 p-7">
      <h1 className="text-2xl font-semibold">Приглашение за доску</h1>
      {!auth.ready ? <p className="mt-4 opacity-60">Загружаем аккаунт…</p> : !auth.user ? <><p className="mt-4 text-sm leading-relaxed opacity-65">Войдите в аккаунт или зарегистрируйтесь, чтобы присоединиться к игре друга.</p><div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => openAuth('login')}>Войти</Button><Button variant="outline" onClick={() => openAuth('register')}>Регистрация</Button></div></> : room ? <><p className="mt-4 text-sm font-medium text-primary">{GAME_MODES[room.mode].label}</p><p className="mt-2 leading-relaxed">Вас ждёт {room.white_name || room.black_name || 'друг'}. Вы будете играть {room.white_name ? 'чёрными' : 'белыми'}.</p><p className="mt-3 break-all font-mono text-xs opacity-50">{room.id}</p><RoomExpiry room={room} />{room.waiting && !room.finished ? <Button className="mt-6 w-full" disabled={busy} onClick={() => void join()}>{busy ? 'Присоединяемся…' : 'Присоединиться к игре'}</Button> : <p className="mt-5 text-sm opacity-65">В этой игре уже заняты оба места.</p>}</> : !error ? <p className="mt-4 opacity-60">Загружаем приглашение…</p> : null}
      {error && <div className="mt-4"><p role="alert" className="text-sm text-[#a32626]">{error}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => setRetry(value => value + 1)}>Попробовать снова</Button></div>}
    </section>
  </main>;
}
