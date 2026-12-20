import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { GameBoard } from '@/components/chess/GameBoard';
import { NavLink } from '@/components/ui/NavLink';
import { GAME_MODES, GAME_MODE_OPTIONS } from '@/constants/modes';
import type { GameMode } from '@/types/training';

export function TrainingView({ mode }: { mode?: GameMode }) {
  if (mode) return <GameBoard key={mode} mode={mode} />;
  return <main className="mx-auto max-w-[960px] py-5 sm:py-8 md:py-12">
    <NavLink href="/" className="inline-flex items-center gap-2 text-sm opacity-65 hover:opacity-100"><ArrowLeft size={16} /> Главная</NavLink>
    <h1 className="mt-6 text-3xl font-semibold md:text-4xl">Тренировка</h1>
    <p className="mt-3 opacity-65">Выберите правила игры и тренируйтесь за обе стороны.</p>
    <div className="mt-8 grid gap-4 md:grid-cols-2">
      {GAME_MODE_OPTIONS.map(mode => {
        const { label, icon, description } = GAME_MODES[mode];
        return <NavLink key={mode} href={`/training/${mode}`} className="group rounded-3xl border border-border bg-white/55 p-5 transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-primary sm:p-8">
          <div className="flex items-start justify-between"><span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-muted text-3xl text-primary">{icon}</span><ArrowUpRight className="opacity-40 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" /></div>
          <h2 className="mt-6 text-xl font-semibold">{label}</h2>
          <p className="mt-3 text-sm leading-relaxed opacity-65">{description}</p>
          <span className="mt-6 inline-block text-sm font-semibold text-primary">Открыть доску →</span>
        </NavLink>;
      })}
    </div>
  </main>;
}
