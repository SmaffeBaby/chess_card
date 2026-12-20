import { useState } from 'react';
import { ArrowLeft, Users, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NavLink } from '@/components/ui/NavLink';
import { ActiveGames } from '@/components/rooms/ActiveGames';
import { useAuth } from '@/composables/useAuth';
import { useRooms } from '@/composables/useRooms';
import { createRoom, roomIdFromInput } from '@/api/rooms';
import { navigate } from '@/router';
import { openAuth } from '@/utils/openAuth';
import { GAME_MODES, GAME_MODE_OPTIONS } from '@/constants/modes';
import type { GameMode } from '@/types/training';
import type { ColorChoice } from '@/types/rooms';
export function FriendsView() {
  const auth = useAuth();
  const games = useRooms(auth.user?.id);
  const [mode, setMode] = useState<GameMode>('28card');
  const [color, setColor] = useState<ColorChoice>('random');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function create() {
    setBusy(true); setError(null);
    try { const room = await createRoom(color, mode); navigate(`/game/${room.id}`); }
    catch (error) { setError(error instanceof Error ? error.message : 'Не удалось создать игру.'); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-[960px] py-5 sm:py-8 md:py-12">
    <NavLink href="/" className="inline-flex items-center gap-2 text-sm opacity-65 hover:opacity-100"><ArrowLeft size={16} /> Главная</NavLink>
    <h1 className="mt-6 text-3xl font-semibold md:text-4xl">Сыграть с другом</h1>
    <p className="mt-3 max-w-xl leading-relaxed opacity-65">Одна ссылка — одна партия. Создавайте несколько игр и возвращайтесь к ним в удобное время.</p>
    {!auth.ready ? <p className="mt-8 opacity-60">Загружаем аккаунт…</p> : !auth.user ? <section className="mt-8 rounded-2xl border border-border bg-white/40 p-7"><Users size={30} className="text-primary" /><h2 className="mt-4 text-xl font-semibold">Войдите, чтобы играть вместе</h2><p className="mt-2 text-sm leading-relaxed opacity-65">Аккаунт сохранит ваши игры и место за доской.</p><div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => openAuth('login')}>Войти</Button><Button variant="outline" onClick={() => openAuth('register')}>Зарегистрироваться</Button></div></section> : <>
      <div className="mt-8 grid items-start gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-white/40 p-4 sm:p-6"><h2 className="text-xl font-semibold">Новая игра</h2><p className="mt-2 text-sm opacity-65">Выберите режим и цвет фигур.</p>
          <fieldset disabled={busy} className="mt-5 grid gap-2"><legend className="mb-2 text-sm font-medium">Режим игры</legend>{GAME_MODE_OPTIONS.map(value => <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${mode === value ? 'border-primary bg-muted' : 'border-border hover:bg-muted/60'}`}><input className="size-4 accent-primary" type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} /><span aria-hidden="true" className="text-xl text-primary">{GAME_MODES[value].icon}</span><span className="text-sm font-medium">{GAME_MODES[value].label}</span></label>)}</fieldset>
          <fieldset disabled={busy} className="mt-5 grid grid-cols-3 gap-2"><legend className="sr-only">Ваша сторона</legend>{([['white','♔','Белые'],['black','♚','Чёрные'],['random','♔♚','Случайно']] as const).map(([value,icon,label]) => <label key={value} className={`cursor-pointer rounded-xl border px-1 py-3 text-center ${color === value ? 'border-primary bg-muted' : 'border-border hover:bg-muted/60'}`}><input className="sr-only" type="radio" name="color" value={value} checked={color === value} onChange={() => setColor(value)} /><span aria-hidden="true" className="block text-2xl">{icon}</span><span className="mt-1 block text-xs">{label}</span></label>)}</fieldset>
          <Button className="mt-5 w-full" disabled={busy} onClick={() => void create()}><Plus size={16} />{busy ? 'Создаём…' : 'Создать игру'}</Button>
        </section>
        <section className="rounded-2xl border border-border bg-white/40 p-4 sm:p-6"><h2 className="text-xl font-semibold">Есть приглашение?</h2><p className="mt-2 text-sm leading-relaxed opacity-65">Вставьте ссылку или уникальный ID игры друга.</p><form className="mt-5 space-y-3" onSubmit={event => { event.preventDefault(); const id = roomIdFromInput(input); if (id) { setError(null); navigate(`/game/${id}`); } else setError('Введите корректную ссылку или ID игры.'); }}><label className="block text-sm">Ссылка или ID<input required value={input} onChange={event => setInput(event.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-base focus-visible:outline-2 focus-visible:outline-primary" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" /></label><Button variant="outline" className="w-full" type="submit">Открыть игру</Button></form></section>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-[#a32626]">{error}</p>}
      <ActiveGames {...games} onRefresh={() => void games.refresh()} />
    </>}
  </main>;
}
