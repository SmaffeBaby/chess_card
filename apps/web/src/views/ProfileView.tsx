import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Clock3, Crown, Flame, Pencil, Swords, Trophy } from 'lucide-react';
import { getProfileStats } from '@/api/rooms';
import { getProfile, type Profile } from '@/api/social';
import { useAuth } from '@/composables/useAuth';
import { Avatar } from '@/components/social/Avatar';
import { ProfileDialog } from '@/components/social/ProfileDialog';
import { ProfileRadar } from '@/components/social/ProfileRadar';
import { PressureComparison } from '@/components/chess/MatchComparison';
import { NavLink } from '@/components/ui/NavLink';
import { Button } from '@/components/ui/button';
import { GAME_MODES, GAME_MODE_OPTIONS } from '@/constants/modes';
import { CARD_RANKS, PIECE_NAMES } from '@/constants/cards';
import { formatDuration } from '@/utils/duration';
import { openAuth } from '@/utils/openAuth';
import type { GameMode } from '@/types/training';
import type { ProfileMatch, ProfileStats } from '@/types/profile';

const ROLES = ['P', 'N', 'B', 'R', 'Q', 'K'];
const pieceName = (role: string) => PIECE_NAMES[role.toLowerCase()] ?? 'Король';
const shortMode: Record<GameMode, string> = { '28card': '28card', '7hands': '7hands', classic: 'Классика' };
const resultText = { win: 'Победа', loss: 'Поражение', draw: 'Ничья' };
const resultColor = { win: 'bg-[#e2eee0] text-primary', loss: 'bg-[#f5e1df] text-[#913a37]', draw: 'bg-muted text-foreground' };
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const share = (a: number, b: number) => a + b ? a / (a + b) * 100 : 0;
const dateTime = (date: string | null) => date ? new Date(date).toLocaleString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

function Panel({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-2xl border border-border bg-white/55 p-4 sm:p-5 ${className}`}><h2 className="mb-3 text-lg font-semibold">{title}</h2>{children}</section>;
}

function UsageList({ entries, kind }: { entries: [string, number][]; kind: 'piece' | 'card' }) {
  const sorted = entries.filter(([, count]) => count > 0).sort((a,b) => b[1] - a[1]);
  const max = sorted[0]?.[1] ?? 0;
  return sorted.length ? <ul className="space-y-3">{sorted.map(([key, count]) => <li key={key}>
    <div className="mb-1 flex items-center justify-between gap-2 text-sm"><span className="font-medium">{kind === 'piece' ? pieceName(key) : <span className="inline-grid size-7 place-items-center rounded border border-border bg-white font-semibold">{key}</span>}</span><span className="font-semibold tabular-nums">{number.format(count)}</span></div>
    <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${count / max * 100}%` }} /></div>
  </li>)}</ul> : <p className="text-sm opacity-65">Пока нет данных.</p>;
}

function PlayerCharacter({ stats }: { stats: ProfileStats }) {
  const { totals, pressure, pieces } = stats;
  const moves = ROLES.map(role => pieces[role]?.moves ?? 0);
  const allMoves = moves.reduce((a,b) => a+b, 0);
  const entropy = allMoves ? -moves.reduce((sum, count) => count ? sum + count/allMoves * Math.log(count/allMoves) : sum, 0) / Math.log(6) * 100 : 0;
  const lives = Object.values(pieces).reduce((sum, p) => sum + p.appearances, 0) + totals.restored;
  const flankPlayer = pressure.queenside.player + pressure.kingside.player;
  const flankOpp = pressure.queenside.opponents + pressure.kingside.opponents;
  const axes = [
    { label: 'Взятия', value: share(totals.captures, totals.deaths), unavailable: !totals.captures && !totals.deaths },
    { label: 'Шахи', value: share(totals.checks, totals.opponent_checks), unavailable: !totals.checks && !totals.opponent_checks },
    { label: 'Центр', value: share(pressure.center.player, pressure.center.opponents), unavailable: !pressure.center.player && !pressure.center.opponents },
    { label: 'Фланги', value: share(flankPlayer, flankOpp), unavailable: !flankPlayer && !flankOpp },
    { label: 'Сохранность', value: lives ? 100 * Math.max(0, lives - totals.deaths) / lives : 0, unavailable: !lives },
    { label: 'Разнообразие', value: entropy, unavailable: !allMoves },
  ];
  return <Panel title="Характер игрока"><ProfileRadar title="Характер игрока" axes={axes} /><details className="text-xs opacity-70"><summary className="cursor-pointer font-medium">Как считаются критерии</summary><p className="mt-2 leading-relaxed">Взятия и шахи — ваша доля от общих взятий и шахов в партиях. Центр и фланги — доля контроля соответствующих клеток. Сохранность — доля сохранившихся жизней фигур с учётом восстановления. Разнообразие — равномерность ходов шестью типами фигур.</p></details></Panel>;
}

function HistoryRow({ match }: { match: ProfileMatch }) {
  return <li className="border-b border-border py-3 last:border-0">
    <NavLink href={`/game/${match.id}`} className="group flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
      <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted text-xl text-primary">{GAME_MODES[match.mode].icon}</div>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">{match.opponent}</p>
        <p className="mt-1 text-xs opacity-70">{shortMode[match.mode]} · {match.color === 'white' ? 'Белые' : 'Чёрные'}</p>
        <p className="mt-0.5 text-xs opacity-60">{match.outcome} · {match.duration_seconds === null ? '—' : `${match.timing_estimated ? '≈ ' : ''}${formatDuration(match.duration_seconds)}`}</p>
        <p className="mt-0.5 text-xs opacity-60">{dateTime(match.started_at)} — {dateTime(match.finished_at)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${resultColor[match.result]}`}>{resultText[match.result]}</span>
        <ArrowUpRight size={15} className="opacity-55 group-hover:opacity-100" />
      </div>
    </NavLink>
  </li>;
}

function MatchHistory({ matches }: { matches: ProfileMatch[] }) {
  const [limit, setLimit] = useState(12);
  const [mode, setMode] = useState<GameMode | 'all'>('all');
  const history = matches.filter(match => mode === 'all' || match.mode === mode);
  return <Panel title="История партий" className="mt-4">
    <div className="mb-3 flex flex-wrap gap-2">
      {(['all', ...GAME_MODE_OPTIONS] as const).map(value => <Button key={value} size="sm" variant={value === mode ? 'default' : 'outline'}
        aria-pressed={value === mode} onClick={() => { setMode(value); setLimit(12); }}>{value === 'all' ? 'Все' : shortMode[value]}</Button>)}
    </div>
    {history.length ? <>
      <ul>{history.slice(0, limit).map(match => <HistoryRow key={match.id} match={match} />)}</ul>
      {history.length > limit && <Button variant="outline" className="mt-3 w-full" onClick={() => setLimit(value => value + 12)}>Показать ещё</Button>}
    </> : <p className="text-sm opacity-65">Завершённых партий пока нет.</p>}
  </Panel>;
}

function PieceKD({ modes }: { modes: ProfileStats['modes'] }) {
  const [mode, setMode] = useState<GameMode>(() => GAME_MODE_OPTIONS.find(value => modes[value].totals.games > 0) ?? '28card');
  return <Panel title="Средний K/D фигур по режимам" className="mt-4">
    <div className="mb-3 flex flex-wrap gap-2">
      {GAME_MODE_OPTIONS.map(value => <Button key={value} variant={value === mode ? 'default' : 'outline'} size="sm" aria-pressed={value === mode} onClick={() => setMode(value)}>{shortMode[value]}</Button>)}
    </div>
    <p className="mb-3 text-xs opacity-65">Средние взятия и потери на одну фигуру в завершённой партии. K/D — отношение всех взятий к потерям. При превращении сохраняется исходная фигура.</p>
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-border text-left text-xs opacity-70"><th className="py-2">Фигура</th><th className="px-2 text-right">Ср. K / D</th><th className="px-2 text-right">K/D</th><th className="px-2 text-right">Ходы</th></tr></thead>
        <tbody className="divide-y divide-border">
          {ROLES.map(role => {
            const piece = modes[mode].pieces[role];
            return <tr key={role}>
              <td className="py-2.5 font-medium">{pieceName(role)}</td>
              <td className="px-2 text-right tabular-nums">{piece?.appearances ? `${number.format(piece.kills / piece.appearances)} / ${number.format(piece.deaths / piece.appearances)}` : '—'}</td>
              <td className="px-2 text-right tabular-nums">{piece?.deaths ? number.format(piece.kills / piece.deaths) : piece?.kills ? '∞' : '—'}</td>
              <td className="px-2 text-right tabular-nums">{piece?.moves ?? 0}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </Panel>;
}

function ModeResults({ modes }: { modes: ProfileStats['modes'] }) {
  const axes = GAME_MODE_OPTIONS.map(mode => {
    const { games, wins } = modes[mode].totals;
    return { label: shortMode[mode], value: games ? wins / games * 100 : 0, unavailable: !games };
  });
  return <Panel title="Результаты по режимам">
    <ProfileRadar title="Доля побед по режимам" axes={axes} />
    <p className="mb-3 text-center text-xs opacity-65">Доля побед среди завершённых партий</p>
    <div className="divide-y divide-border">
      {GAME_MODE_OPTIONS.map(mode => {
        const totals = modes[mode].totals;
        return <div key={mode} className="flex items-center justify-between gap-2 py-2 text-sm">
          <span className="font-medium">{shortMode[mode]} <span className="text-xs opacity-65">· {totals.games} игр</span></span>
          <span className="font-mono text-xs tabular-nums" aria-label={`${totals.wins} побед, ${totals.losses} поражений, ${totals.draws} ничьих`}>
            <span className="text-primary">{totals.wins} П</span> / {totals.losses} Пор / {totals.draws} Н
          </span>
        </div>;
      })}
    </div>
  </Panel>;
}

function ProfileDashboard({ profile, stats, onEdit }: { profile: Pick<Profile, 'display_name' | 'avatar_path'>; stats: ProfileStats; onEdit?: () => void }) {
  const { totals, pressure, best_kills: record } = stats;
  const summary = [
    { label: 'Всего партий', value: number.format(totals.games), Icon: Swords },
    { label: 'Победы', value: number.format(totals.wins), Icon: Trophy },
    { label: 'Поражения / ничьи', value: `${totals.losses} / ${totals.draws}`, Icon: Swords },
    { label: 'Время в партиях', value: formatDuration(totals.seconds), Icon: Clock3 },
  ];
  return <>
    <header className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-[#243c30] p-5 text-[#f5f4ee] sm:p-7">
      <div className="flex min-w-0 items-center gap-4">
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15 [&>span]:size-14 [&>span]:text-xl"><Avatar profile={profile} /></div>
        <div className="min-w-0"><p className="text-xs opacity-65">Профиль игрока</p><h1 className="break-words text-2xl font-semibold sm:text-3xl">{profile.display_name}</h1></div>
      </div>
      {onEdit && <Button variant="outline" size="sm" className="text-foreground" onClick={onEdit}><Pencil size={14} /> Редактировать</Button>}
    </header>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
      {summary.map(item => <section key={item.label} className="min-w-0 rounded-xl border border-border bg-white/60 p-3 sm:p-4">
        <p className="flex items-center gap-1.5 text-xs opacity-75"><item.Icon size={15} className="shrink-0 text-primary" />{item.label}</p>
        <p className="mt-2 break-words text-lg font-semibold tabular-nums sm:text-2xl">{item.value}</p>
      </section>)}
    </div>
    {totals.estimated_games > 0 && <p className="mt-2 text-xs opacity-65">Время {totals.estimated_games} старых партий приблизительное, от момента создания приглашения.</p>}
    <div className="mt-4 grid gap-3 md:grid-cols-2"><ModeResults modes={stats.modes} /><PlayerCharacter stats={stats} /></div>
    <div className="mt-4">
      <PressureComparison pressure={{ samples: pressure.samples,
        queenside: { white: pressure.queenside.player, black: pressure.queenside.opponents },
        center: { white: pressure.center.player, black: pressure.center.opponents },
        kingside: { white: pressure.kingside.player, black: pressure.kingside.opponents },
      }} labels={{ white: 'Вы', black: 'Соперники' }} />
    </div>
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <Panel title="Самые используемые фигуры"><UsageList kind="piece" entries={ROLES.map(role => [role, stats.pieces[role]?.moves ?? 0])} /></Panel>
      <Panel title="Самые используемые карты"><UsageList kind="card" entries={CARD_RANKS.map(rank => [rank, stats.cards[rank] ?? 0])} /></Panel>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <Panel title="Рекорд взятий">
        {record ? <NavLink href={`/game/${record.room_id}`} className="flex items-center gap-3 rounded-xl bg-[#f4ead1] p-3">
          <Crown size={24} className="text-[#805a22]"/><div className="min-w-0 flex-1"><p className="font-semibold">{pieceName(record.piece[1])} · {record.start_square}</p><p className="text-xs opacity-70">{shortMode[record.mode]} · взятий одной фигурой</p></div><strong className="text-2xl text-[#805a22]">{record.kills}</strong>
        </NavLink> : <p className="text-sm opacity-65">Пока нет взятий.</p>}
      </Panel>
      <Panel title="RAMPAGE">
        <div className="flex items-center gap-3 rounded-xl bg-muted p-3"><Flame size={25} className="text-[#9b763d]"/>
          <div className="flex-1"><p className="font-semibold">Серии из пяти и более взятий</p><p className="text-xs opacity-70">Одной фигурой за одну жизнь</p></div><strong className="text-2xl text-primary">{totals.rampages}</strong>
        </div>
      </Panel>
    </div>
    <PieceKD modes={stats.modes} />
    <MatchHistory matches={stats.history} />
  </>;
}

export function ProfileView() {
  const auth = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setError(null); setStats(null); setProfile(null);
    if (auth.user) void Promise.all([getProfile(auth.user.id), getProfileStats()]).then(([profile, stats]) => {
      if (active) { setProfile(profile); setStats(stats); }
    }).catch(error => { if (active) setError(error instanceof Error ? error.message : 'Не удалось загрузить профиль.'); });
    return () => { active = false; };
  }, [auth.user?.id, refresh]);
  return <main className="mx-auto max-w-[960px] py-5 sm:py-10">
    <NavLink href="/" className="inline-flex items-center gap-2 text-sm opacity-65 hover:opacity-100"><ArrowLeft size={16}/> Главная</NavLink>
    {!auth.ready ? <p className="mt-8 opacity-65">Загружаем профиль…</p> : !auth.user ? <section className="mt-6 rounded-2xl border border-border bg-white/55 p-6">
      <h1 className="text-2xl font-semibold">Профиль игрока</h1><p className="mt-2 text-sm opacity-70">Войдите, чтобы просмотреть историю и статистику партий.</p><Button className="mt-4" onClick={() => openAuth('login')}>Войти</Button>
    </section> : error ? <div className="mt-6">
      <p role="alert" className="text-sm text-[#a32626]">{error}</p><Button className="mt-3" variant="outline" onClick={() => setRefresh(value => value + 1)}>Повторить</Button>
    </div> : !stats ? <p role="status" className="mt-8 opacity-65">Загружаем статистику…</p> : <>
      <ProfileDashboard profile={profile ?? { display_name: auth.user.user_metadata.display_name || 'Игрок', avatar_path: null }} stats={stats} onEdit={profile ? () => setEdit(true) : undefined} />
      {edit && profile && <ProfileDialog profile={profile} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); setRefresh(value => value + 1); window.dispatchEvent(new Event('profile-updated')); }} />}
    </>}
  </main>;
}
