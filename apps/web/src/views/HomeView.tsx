import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { UserDirectory } from '@/components/social/UserDirectory';
import { ArrowUpRight, GraduationCap, Users } from 'lucide-react';
import { NavLink } from '@/components/ui/NavLink';
import { ActiveGames } from '@/components/rooms/ActiveGames';
import { useAuth } from '@/composables/useAuth';
import { useRooms } from '@/composables/useRooms';
export function HomeView() {
  const [panel, setPanel] = useState<'games' | 'users'>('games');
  const auth = useAuth();
  const games = useRooms(auth.user?.id);
  return <main className="mx-auto max-w-[960px] py-5 sm:py-10 md:py-16">
    <h1 className="sr-only">Выберите режим игры</h1>
    <div className="grid gap-3 sm:gap-5 md:grid-cols-2">
      <NavLink href="/training" className="group relative overflow-hidden rounded-3xl border border-border bg-white/55 p-5 transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-primary md:p-8">
        <div className="flex items-start justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary"><GraduationCap size={26} /></span><ArrowUpRight className="opacity-40 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" /></div>
        <h2 className="mt-4 text-xl sm:mt-9 sm:text-2xl font-semibold">Тренировка</h2><p className="mt-3 max-w-xs text-sm leading-relaxed opacity-65">Играйте за обе стороны в 28card, 7hands или классические шахматы.</p><span className="mt-4 inline-flex sm:mt-7 items-center gap-2 text-sm font-semibold text-primary">Открыть доску <span aria-hidden="true">→</span></span>
      </NavLink>
      <NavLink href="/friends" className="group relative overflow-hidden rounded-3xl border border-[#243c30] bg-[#243c30] p-5 text-[#f5f4ee] transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:p-8">
        <span aria-hidden="true" className="pointer-events-none absolute -right-4 bottom-1 rotate-12 text-[160px] leading-none text-white/5">♠</span>
        <div className="relative flex items-start justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#d3c59a]"><Users size={26} /></span><ArrowUpRight className="opacity-50 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" /></div>
        <h2 className="relative mt-4 text-xl sm:mt-9 sm:text-2xl font-semibold">Сыграть с другом</h2><p className="relative mt-3 max-w-xs text-sm leading-relaxed opacity-70">Выберите режим и сторону, создайте игру и пригласите друга по ссылке или ID.</p><span className="relative mt-4 inline-flex sm:mt-7 items-center gap-2 text-sm font-semibold text-[#d3c59a]">Создать или найти игру <span aria-hidden="true">→</span></span>
      </NavLink>
    </div>
    {auth.user && <section aria-label="Игры и пользователи" className="mt-5 rounded-2xl border border-border bg-white/40 p-4 sm:mt-8 sm:p-5 md:p-6">
      <div role="group" aria-label="Разделы" className="mb-5 flex flex-wrap gap-2 border-b border-border pb-4">
        <Button size="sm" variant={panel === 'games' ? 'default' : 'outline'} aria-pressed={panel === 'games'} onClick={() => setPanel('games')}>Активные игры</Button>
        <Button size="sm" variant={panel === 'users' ? 'default' : 'outline'} aria-pressed={panel === 'users'} onClick={() => setPanel('users')}>Пользователи</Button>
      </div>
      {panel === 'games' ? <ActiveGames {...games} embedded onRefresh={() => void games.refresh()} /> : <UserDirectory key={auth.user.id} userId={auth.user.id} />}
    </section>}
  </main>;
}
